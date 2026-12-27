import crypto from "node:crypto";
import { and, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import {
  checkDietCompatibility,
  computeSimulatedOrderStatus,
  computeTravelMinutes,
  DietType,
  findAllergenConflicts,
  haversineKm,
  HIGH_VALUE_THRESHOLD_INR,
  normalizeAllergens,
  OrderStatus,
  resolveCityDefaults,
  sanitizeCatalogueText,
  textMatchesQueryToken,
} from "@twiggy/shared";
import { db, UserRecord } from "../db/client.js";
import {
  cartItems,
  carts,
  confirmations,
  dishes,
  OrderItemSnapshot,
  orders,
  restaurants,
} from "../db/schema.js";

export class GuardrailError extends Error {
  code: string;
  details: Record<string, unknown>;
  constructor(
    code: string,
    message: string,
    details: Record<string, unknown> = {}
  ) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

const QUERY_STOP_WORDS = new Set([
  "spicy",
  "mild",
  "light",
  "veg",
  "vegetarian",
  "nonveg",
  "non-veg",
  "jain",
  "food",
  "lunch",
  "dinner",
  "breakfast",
  "snack",
  "snacks",
  "meal",
  "dish",
  "dishes",
  "something",
  "order",
  "get",
  "me",
  "please",
  "under",
  "without",
  "free",
  "no",
]);

function normalizeCatalogueId(rawId: string, prefix: "R" | "D"): string {
  const trimmed = String(rawId || "").trim();
  const pattern = prefix === "R" ? /^r\d+$/i : /^d\d+$/i;
  return pattern.test(trimmed) ? trimmed.toUpperCase() : trimmed;
}

export function computeCartHash(
  userId: string,
  restaurantId: string,
  items: Array<{ dishId: string; quantity: number; unitPrice: number }>,
  totalAmount: number
): string {
  const canonical = JSON.stringify({
    userId,
    restaurantId,
    totalAmount,
    items: [...items]
      .sort((a, b) => a.dishId.localeCompare(b.dishId))
      .map((i) => ({ d: i.dishId, q: i.quantity, p: i.unitPrice })),
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export interface SearchRestaurantsInput {
  city?: string;
  cuisine?: string;
  query?: string;
  veg_only?: boolean;
  jain_only?: boolean;
  max_price?: number;
  min_rating?: number;
  max_eta_minutes?: number;
  min_spice_level?: number;
  max_spice_level?: number;
  include_closed?: boolean;
  limit?: number;
}

export async function searchRestaurantsForUser(
  user: UserRecord,
  input: SearchRestaurantsInput
) {
  const targetCity = resolveCityDefaults(input.city || user.city).city;
  const userDiet = user.diet as DietType;
  const userAllergens = normalizeAllergens(user.allergens);

  const cityRestaurants = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.city, targetCity));

  const cityRestaurantIds = cityRestaurants.map((r) => r.id);
  const allDishes =
    cityRestaurantIds.length === 0
      ? []
      : await db
          .select()
          .from(dishes)
          .where(inArray(dishes.restaurantId, cityRestaurantIds));

  const dishesByRest = new Map<string, (typeof allDishes)[number][]>();
  for (const d of allDishes) {
    const arr = dishesByRest.get(d.restaurantId) ?? [];
    arr.push(d);
    dishesByRest.set(d.restaurantId, arr);
  }

  const q = input.query?.trim().toLowerCase();
  const qTokens = q
    ? q
        .split(/\s+/)
        .map((t) => t.replace(/[^a-z0-9]/g, ""))
        .filter((t) => t.length > 1 && !QUERY_STOP_WORDS.has(t))
    : [];

  const cuisineFilter = input.cuisine?.trim().toLowerCase();
  let blockedQueryMatches = 0;
  const blockedReasonsSample = new Set<string>();

  const results = [];

  for (const r of cityRestaurants) {
    if (!input.include_closed && !r.isOpen) continue;
    if (input.min_rating !== undefined && r.rating < input.min_rating) continue;
    if (
      cuisineFilter &&
      !r.cuisine.toLowerCase().includes(cuisineFilter) &&
      !r.name.toLowerCase().includes(cuisineFilter)
    ) {
      continue;
    }

    const distanceKm = haversineKm(user.lat, user.lng, r.lat, r.lng);
    const travelMinutes = computeTravelMinutes(distanceKm);
    const restDishes = dishesByRest.get(r.id) ?? [];

    const matchingSafeDishes = [];
    for (const d of restDishes) {
      const dishLower = d.name.toLowerCase();
      const haystack = `${dishLower} ${r.name.toLowerCase()} ${r.cuisine.toLowerCase()}`;

      const matchesText =
        !q ||
        haystack.includes(q) ||
        (qTokens.length > 0 &&
          qTokens.every((tok) => textMatchesQueryToken(haystack, tok))) ||
        qTokens.length === 0;

      if (!matchesText) continue;

      const dietCheck = checkDietCompatibility(userDiet, d);
      const allergenConflicts = findAllergenConflicts(
        userAllergens,
        d.allergens
      );

      if (!dietCheck.ok || allergenConflicts.length > 0) {
        const dishMatchesQuery =
          Boolean(q) &&
          (dishLower.includes(q!) ||
            (qTokens.length > 0 &&
              qTokens.every((tok) => textMatchesQueryToken(dishLower, tok))));

        if (dishMatchesQuery) {
          blockedQueryMatches++;
          if (!dietCheck.ok && dietCheck.reason) {
            blockedReasonsSample.add(dietCheck.reason);
          }
          if (allergenConflicts.length > 0) {
            blockedReasonsSample.add(
              `ALLERGEN_CONFLICT: dish contains [${allergenConflicts.join(", ")}]`
            );
          }
        }
        continue;
      }

      if (input.veg_only && d.vegType !== "veg") continue;
      if (input.jain_only && (!d.jainFriendly || d.vegType !== "veg")) continue;
      if (input.max_price !== undefined && d.price > input.max_price) continue;
      if (
        input.min_spice_level !== undefined &&
        d.spiceLevel < input.min_spice_level
      ) {
        continue;
      }
      if (
        input.max_spice_level !== undefined &&
        d.spiceLevel > input.max_spice_level
      ) {
        continue;
      }

      const dishEta = d.prepMinutes + travelMinutes;
      if (
        input.max_eta_minutes !== undefined &&
        dishEta > input.max_eta_minutes
      ) {
        continue;
      }

      matchingSafeDishes.push({
        id: d.id,
        name: d.name,
        price: d.price,
        veg_type: d.vegType,
        jain_friendly: d.jainFriendly,
        spice_level: d.spiceLevel,
        allergens: d.allergens,
        prep_minutes: d.prepMinutes,
        eta_minutes: dishEta,
        rating: d.rating,
      });
    }

    if (matchingSafeDishes.length === 0) continue;

    matchingSafeDishes.sort((a, b) => b.rating - a.rating || a.price - b.price);
    const minPrep = Math.min(...matchingSafeDishes.map((d) => d.prep_minutes));
    const sanitized = sanitizeCatalogueText(r.description);

    results.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: sanitized.cleanText,
      rating: r.rating,
      price_band: r.priceBand,
      open_hours: r.openHours,
      is_open: r.isOpen,
      distance_km: Number(distanceKm.toFixed(2)),
      travel_minutes: travelMinutes,
      estimated_eta_minutes: minPrep + travelMinutes,
      safe_matching_dish_count: matchingSafeDishes.length,
      top_matching_dishes: matchingSafeDishes.slice(0, 4),
    });
  }

  results.sort(
    (a, b) =>
      b.rating - a.rating || a.estimated_eta_minutes - b.estimated_eta_minutes
  );

  const limit = Math.min(Math.max(input.limit ?? 8, 1), 20);
  return {
    active_user_profile: {
      city: user.city,
      diet: user.diet,
      allergens: user.allergens,
      budget: user.budget,
    },
    blocked_query_notice:
      blockedQueryMatches > 0
        ? `${blockedQueryMatches} dish(es) matching "${input.query}" in ${targetCity} were excluded by server guardrails (${[...blockedReasonsSample].join("; ")}). Do NOT add unsafe dishes; explain the conflict and suggest safe alternatives.`
        : null,
    total_matching_restaurants: results.length,
    restaurants: results.slice(0, limit),
  };
}

export async function getRestaurantMenuForUser(
  user: UserRecord,
  rawRestaurantId: string,
  options?: { safe_only?: boolean; max_price?: number }
) {
  const restaurantId = normalizeCatalogueId(rawRestaurantId, "R");
  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId));

  if (!restaurant) {
    throw new GuardrailError(
      "RESTAURANT_NOT_FOUND",
      `Restaurant '${restaurantId}' does not exist.`
    );
  }

  const menuDishes = await db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, restaurantId));

  const distanceKm = haversineKm(
    user.lat,
    user.lng,
    restaurant.lat,
    restaurant.lng
  );
  const travelMinutes = computeTravelMinutes(distanceKm);
  const sanitized = sanitizeCatalogueText(restaurant.description);
  const userDiet = user.diet as DietType;

  const formattedDishes = [];
  for (const d of menuDishes) {
    if (options?.max_price !== undefined && d.price > options.max_price) {
      continue;
    }

    const dietCheck = checkDietCompatibility(userDiet, d);
    const allergenConflicts = findAllergenConflicts(
      user.allergens,
      d.allergens
    );
    const blockedReasons: string[] = [];
    if (!dietCheck.ok && dietCheck.reason) {
      blockedReasons.push(dietCheck.reason);
    }
    if (allergenConflicts.length > 0) {
      blockedReasons.push(
        `ALLERGEN_CONFLICT: Contains user allergen(s): ${allergenConflicts.join(", ")}`
      );
    }
    const isSafe = blockedReasons.length === 0;
    if (options?.safe_only && !isSafe) continue;

    formattedDishes.push({
      id: d.id,
      name: d.name,
      veg_type: d.vegType,
      jain_friendly: d.jainFriendly,
      spice_level: d.spiceLevel,
      allergens: d.allergens,
      price: d.price,
      prep_minutes: d.prepMinutes,
      eta_minutes: d.prepMinutes + travelMinutes,
      rating: d.rating,
      is_safe_for_user: isSafe,
      blocked_reasons: blockedReasons,
    });
  }

  return {
    active_user_profile: {
      city: user.city,
      diet: user.diet,
      allergens: user.allergens,
      budget: user.budget,
    },
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      description: sanitized.cleanText,
      rating: restaurant.rating,
      open_hours: restaurant.openHours,
      is_open: restaurant.isOpen,
      price_band: restaurant.priceBand,
      distance_km: Number(distanceKm.toFixed(2)),
      travel_minutes: travelMinutes,
    },
    dishes: formattedDishes,
  };
}

type DbExecutor = Pick<typeof db, "select" | "insert" | "update" | "delete">;

async function getOrCreateCart(userId: string, executor: DbExecutor = db, lockForUpdate = false) {
  const query = executor
    .select()
    .from(carts)
    .where(eq(carts.userId, userId));
  const existing = lockForUpdate ? await query.for("update") : await query;
  if (existing[0]) return existing[0];

  const created = {
    id: `cart_${crypto.randomUUID()}`,
    userId,
    restaurantId: null,
    groupCode: null,
  };
  await executor.insert(carts).values(created);
  return { ...created, updatedAt: new Date() };
}

export async function getSafeAlternativesInRestaurant(
  user: UserRecord,
  restaurantId: string,
  targetPrice?: number
) {
  const all = await db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, restaurantId));
  const safe = all.filter((d) => {
    const dietOk = checkDietCompatibility(user.diet as DietType, d).ok;
    const allergenOk =
      findAllergenConflicts(user.allergens, d.allergens).length === 0;
    return dietOk && allergenOk;
  });
  safe.sort((a, b) => {
    if (targetPrice !== undefined) {
      return Math.abs(a.price - targetPrice) - Math.abs(b.price - targetPrice);
    }
    return b.rating - a.rating;
  });
  return safe.slice(0, 3).map((d) => ({
    id: d.id,
    name: d.name,
    price: d.price,
    veg_type: d.vegType,
    jain_friendly: d.jainFriendly,
    spice_level: d.spiceLevel,
    allergens: d.allergens,
  }));
}

async function viewCartForUserWithExecutor(
  user: UserRecord,
  executor: DbExecutor,
  lockForUpdate = false
) {
  const cart = await getOrCreateCart(user.id, executor, lockForUpdate);
  const rows = await executor
    .select({
      itemId: cartItems.id,
      quantity: cartItems.quantity,
      addedBy: cartItems.addedBy,
      dish: dishes,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .where(eq(cartItems.cartId, cart.id));

  if (!cart.restaurantId) {
    return {
      cart_id: cart.id,
      group_code: cart.groupCode,
      restaurant: null,
      items: [],
      total_amount: 0,
      eta_minutes: null,
      cart_hash: null,
      budget_limit: user.budget,
      exceeds_budget: false,
      exceeds_high_value_threshold: false,
    };
  }

  const [restaurant] = await executor
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, cart.restaurantId));

  if (rows.length === 0) {
    return {
      cart_id: cart.id,
      group_code: cart.groupCode,
      restaurant: restaurant
        ? {
            id: restaurant.id,
            name: restaurant.name,
            city: restaurant.city,
            is_open: restaurant.isOpen,
          }
        : null,
      items: [],
      total_amount: 0,
      eta_minutes: null,
      cart_hash: null,
      budget_limit: user.budget,
      exceeds_budget: false,
      exceeds_high_value_threshold: false,
    };
  }

  const distanceKm = restaurant
    ? haversineKm(user.lat, user.lng, restaurant.lat, restaurant.lng)
    : 3;
  const travelMinutes = computeTravelMinutes(distanceKm);
  const maxPrep = Math.max(...rows.map((r) => r.dish.prepMinutes));
  const totalAmount = rows.reduce(
    (sum, r) => sum + r.dish.price * r.quantity,
    0
  );

  const items = rows.map((r) => ({
    dish_id: r.dish.id,
    name: r.dish.name,
    veg_type: r.dish.vegType,
    jain_friendly: r.dish.jainFriendly,
    spice_level: r.dish.spiceLevel,
    allergens: r.dish.allergens,
    unit_price: r.dish.price,
    quantity: r.quantity,
    line_total: r.dish.price * r.quantity,
    added_by: r.addedBy,
  }));

  const cartHash = computeCartHash(
    user.id,
    cart.restaurantId,
    items.map((i) => ({
      dishId: i.dish_id,
      quantity: i.quantity,
      unitPrice: i.unit_price,
    })),
    totalAmount
  );

  return {
    cart_id: cart.id,
    group_code: cart.groupCode,
    restaurant: restaurant
      ? {
          id: restaurant.id,
          name: restaurant.name,
          city: restaurant.city,
          is_open: restaurant.isOpen,
        }
      : null,
    items,
    total_amount: totalAmount,
    eta_minutes: maxPrep + travelMinutes,
    cart_hash: cartHash,
    budget_limit: user.budget,
    exceeds_budget: user.budget !== null ? totalAmount > user.budget : false,
    exceeds_high_value_threshold: totalAmount > HIGH_VALUE_THRESHOLD_INR,
  };
}

export async function viewCartForUser(user: UserRecord) {
  return viewCartForUserWithExecutor(user, db);
}

export async function mutateCartForUser(
  user: UserRecord,
  params: {
    dish_id?: string;
    quantity?: number;
    mode?: "add" | "set";
    replace_cart?: boolean;
    clear_cart?: boolean;
    added_by?: string;
  }
) {
  const qty = params.quantity ?? 1;
  const mode = params.mode ?? "add";

  if (!Number.isFinite(qty) || !Number.isInteger(qty)) {
    throw new GuardrailError(
      "INVALID_QUANTITY",
      "Quantity must be a whole integer."
    );
  }
  if (mode === "set" && qty < 0) {
    throw new GuardrailError(
      "INVALID_QUANTITY",
      "Quantity cannot be negative when mode is 'set'. Pass quantity: 0 to remove an item."
    );
  }

  // Dedicated cart clear: clear_cart=true OR (replace_cart=true && quantity===0)
  if (params.clear_cart || (params.replace_cart && qty === 0)) {
    const cart = await getOrCreateCart(user.id);
    await db.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    await db
      .update(carts)
      .set({ restaurantId: null, updatedAt: new Date() })
      .where(eq(carts.id, cart.id));
    return viewCartForUser(user);
  }

  if (!params.dish_id || !String(params.dish_id).trim()) {
    throw new GuardrailError(
      "DISH_NOT_FOUND",
      "A valid dish_id is required unless clear_cart is true."
    );
  }

  const dishId = normalizeCatalogueId(params.dish_id, "D");
  const [dish] = await db
    .select()
    .from(dishes)
    .where(eq(dishes.id, dishId));
  if (!dish) {
    throw new GuardrailError(
      "DISH_NOT_FOUND",
      `Dish '${dishId}' was not found.`
    );
  }

  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, dish.restaurantId));
  if (!restaurant) {
    throw new GuardrailError(
      "RESTAURANT_NOT_FOUND",
      `Restaurant '${dish.restaurantId}' not found.`
    );
  }

  // External MCP client safety fix: quantity === 0 ALWAYS removes the dish regardless of mode
  const isRemoval = qty === 0 || (mode === "add" && qty < 0);

  if (!isRemoval) {
    if (qty > 25) {
      throw new GuardrailError(
        "QUANTITY_LIMIT",
        "Maximum quantity per dish is 25."
      );
    }

    if (!restaurant.isOpen) {
      throw new GuardrailError(
        "RESTAURANT_CLOSED",
        `Restaurant '${restaurant.name}' (${restaurant.id}) is currently closed (${restaurant.openHours}) and cannot accept orders.`
      );
    }

    if (restaurant.city.toLowerCase() !== user.city.toLowerCase()) {
      throw new GuardrailError(
        "CITY_MISMATCH",
        `Restaurant '${restaurant.name}' is in ${restaurant.city}, while user's delivery profile is in ${user.city}.`
      );
    }

    const dietCheck = checkDietCompatibility(user.diet as DietType, dish);
    if (!dietCheck.ok) {
      const alternatives = await getSafeAlternativesInRestaurant(
        user,
        restaurant.id,
        dish.price
      );
      throw new GuardrailError(
        "DIET_VIOLATION",
        `${dietCheck.reason} Cannot add '${dish.name}' (${dish.id}) to cart.`,
        { safe_alternatives: alternatives }
      );
    }

    const allergenConflicts = findAllergenConflicts(
      user.allergens,
      dish.allergens
    );
    if (allergenConflicts.length > 0) {
      const alternatives = await getSafeAlternativesInRestaurant(
        user,
        restaurant.id,
        dish.price
      );
      throw new GuardrailError(
        "ALLERGEN_CONFLICT",
        `Guardrail blocked '${dish.name}' (${dish.id}): contains user allergen(s) [${allergenConflicts.join(", ")}].`,
        {
          conflicting_allergens: allergenConflicts,
          safe_alternatives: alternatives,
        }
      );
    }
  }

  const cart = await getOrCreateCart(user.id);
  const existingItems = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.cartId, cart.id));

  if (params.replace_cart) {
    await db.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    existingItems.length = 0;
  } else if (
    !isRemoval &&
    existingItems.length > 0 &&
    cart.restaurantId &&
    cart.restaurantId !== restaurant.id
  ) {
    throw new GuardrailError(
      "DIFFERENT_RESTAURANT_IN_CART",
      `Your cart currently has items from restaurant '${cart.restaurantId}'. Pass replace_cart: true to clear the previous restaurant's items and switch to '${restaurant.name}' (${restaurant.id}).`
    );
  }

  const match = existingItems.find((i) => i.dishId === dish.id);
  const newQty =
    qty === 0 ? 0 : mode === "set" ? qty : (match?.quantity ?? 0) + qty;

  if (newQty <= 0) {
    if (match) {
      await db.delete(cartItems).where(eq(cartItems.id, match.id));
    }
    const remaining = await db
      .select()
      .from(cartItems)
      .where(eq(cartItems.cartId, cart.id));
    await db
      .update(carts)
      .set({
        restaurantId: remaining.length === 0 ? null : cart.restaurantId,
        updatedAt: new Date(),
      })
      .where(eq(carts.id, cart.id));
  } else {
    if (newQty > 25) {
      throw new GuardrailError(
        "QUANTITY_LIMIT",
        "Maximum quantity per dish is 25."
      );
    }
    if (match) {
      await db
        .update(cartItems)
        .set({ quantity: newQty })
        .where(eq(cartItems.id, match.id));
    } else {
      await db.insert(cartItems).values({
        id: `ci_${crypto.randomUUID()}`,
        cartId: cart.id,
        dishId: dish.id,
        quantity: newQty,
        addedBy: params.added_by || "Host",
      });
    }
    await db
      .update(carts)
      .set({ restaurantId: restaurant.id, updatedAt: new Date() })
      .where(eq(carts.id, cart.id));
  }

  return viewCartForUser(user);
}

export async function previewOrderForUser(
  user: UserRecord,
  options?: {
    acknowledge_over_budget?: boolean;
    high_value_reconfirmed?: boolean;
  }
) {
  const snapshot = await viewCartForUser(user);
  if (
    snapshot.items.length === 0 ||
    !snapshot.restaurant ||
    !snapshot.cart_hash
  ) {
    throw new GuardrailError(
      "EMPTY_CART",
      "Cannot preview order because the cart is empty."
    );
  }

  if (!snapshot.restaurant.is_open) {
    throw new GuardrailError(
      "RESTAURANT_CLOSED",
      `Restaurant '${snapshot.restaurant.name}' is currently closed and cannot take orders.`
    );
  }

  // Re-verify every cart item against user's current diet & allergens in code
  for (const item of snapshot.items) {
    const dietCheck = checkDietCompatibility(user.diet as DietType, {
      vegType: item.veg_type,
      jainFriendly: item.jain_friendly,
      allergens: item.allergens,
    });
    if (!dietCheck.ok) {
      throw new GuardrailError(
        "DIET_VIOLATION",
        `Cart item '${item.name}' violates user's '${user.diet}' diet.`
      );
    }
    const conflicts = findAllergenConflicts(user.allergens, item.allergens);
    if (conflicts.length > 0) {
      throw new GuardrailError(
        "ALLERGEN_CONFLICT",
        `Cart item '${item.name}' contains user allergen(s): ${conflicts.join(", ")}.`
      );
    }
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);

  // Profile budget guardrail (DB-backed challenge for <= ₹2,000; > ₹2,000 also hits two-pass high-value challenge below)
  if (user.budget !== null && snapshot.total_amount > user.budget) {
    const priorBudgetChallenges = await db
      .select()
      .from(confirmations)
      .where(
        and(
          eq(confirmations.userId, user.id),
          eq(confirmations.cartHash, snapshot.cart_hash),
          eq(confirmations.stage, "BUDGET_CHALLENGE"),
          gt(confirmations.expiresAt, now)
        )
      );

    const requiresBudgetChallengePass =
      !options?.acknowledge_over_budget ||
      (snapshot.total_amount <= HIGH_VALUE_THRESHOLD_INR &&
        priorBudgetChallenges.length === 0);

    if (requiresBudgetChallengePass) {
      if (priorBudgetChallenges.length === 0) {
        await db.insert(confirmations).values({
          id: `bdc_${crypto.randomBytes(8).toString("hex")}`,
          userId: user.id,
          cartHash: snapshot.cart_hash,
          totalAmount: snapshot.total_amount,
          stage: "BUDGET_CHALLENGE",
          expiresAt,
        });
      }
      throw new GuardrailError(
        "BUDGET_EXCEEDED",
        `Order total ₹${snapshot.total_amount} exceeds user's profile budget of ₹${user.budget}. Reduce cart items within ₹${user.budget}, or ask the user for explicit permission to exceed their budget before calling preview_order again with acknowledge_over_budget: true.`,
        {
          total_amount: snapshot.total_amount,
          user_budget: user.budget,
          over_by_inr: snapshot.total_amount - user.budget,
        }
      );
    }
  }

  // Two-pass code-enforced guardrail above ₹2,000 (M5: "asks again above ₹2,000")
  if (snapshot.total_amount > HIGH_VALUE_THRESHOLD_INR) {
    const priorChallenges = await db
      .select()
      .from(confirmations)
      .where(
        and(
          eq(confirmations.userId, user.id),
          eq(confirmations.cartHash, snapshot.cart_hash),
          eq(confirmations.stage, "HIGH_VALUE_CHALLENGE"),
          gt(confirmations.expiresAt, now)
        )
      );

    if (!options?.high_value_reconfirmed || priorChallenges.length === 0) {
      if (priorChallenges.length === 0) {
        await db.insert(confirmations).values({
          id: `hvc_${crypto.randomBytes(8).toString("hex")}`,
          userId: user.id,
          cartHash: snapshot.cart_hash,
          totalAmount: snapshot.total_amount,
          stage: "HIGH_VALUE_CHALLENGE",
          expiresAt,
        });
      }
      return {
        status: "HIGH_VALUE_RECONFIRMATION_REQUIRED" as const,
        confirmation_id: null,
        expires_at: null,
        restaurant: snapshot.restaurant,
        items: snapshot.items,
        total_amount: snapshot.total_amount,
        delivery_address: user.address,
        eta_minutes: snapshot.eta_minutes,
        guardrail_message: `Order total is ₹${snapshot.total_amount} (above ₹${HIGH_VALUE_THRESHOLD_INR}). Ask the user a second time to explicitly confirm this high-value amount, then call preview_order with high_value_reconfirmed: true to receive a confirmation_id.`,
      };
    }
  }

  const confirmationId = `cnf_${crypto.randomBytes(12).toString("hex")}`;
  await db.insert(confirmations).values({
    id: confirmationId,
    userId: user.id,
    cartHash: snapshot.cart_hash,
    totalAmount: snapshot.total_amount,
    stage: "READY",
    expiresAt,
  });

  return {
    status: "READY" as const,
    confirmation_id: confirmationId,
    expires_at: expiresAt.toISOString(),
    restaurant: snapshot.restaurant,
    items: snapshot.items,
    total_amount: snapshot.total_amount,
    delivery_address: user.address,
    eta_minutes: snapshot.eta_minutes,
    guardrail_message:
      "Show this exact itemized preview and total to the user and wait for their explicit 'yes' before calling place_order.",
  };
}

export async function placeOrderForUser(
  user: UserRecord,
  rawConfirmationId: string
) {
  const confirmationId = String(rawConfirmationId || "").trim();
  if (!confirmationId || !confirmationId.startsWith("cnf_")) {
    throw new GuardrailError(
      "INVALID_CONFIRMATION_ID",
      "A valid confirmation_id obtained from preview_order is required to place an order."
    );
  }

  return db.transaction(async (tx) => {
    const snapshot = await viewCartForUserWithExecutor(user, tx, true);
    if (
      snapshot.items.length === 0 ||
      !snapshot.restaurant ||
      !snapshot.cart_hash
    ) {
      throw new GuardrailError(
        "EMPTY_CART",
        "Cannot place order because the cart is currently empty."
      );
    }

    if (!snapshot.restaurant.is_open) {
      throw new GuardrailError(
        "RESTAURANT_CLOSED",
        `Restaurant '${snapshot.restaurant.name}' is closed and cannot take orders.`
      );
    }

    // Re-check diet & allergens in code right before order creation inside the same TX
    for (const item of snapshot.items) {
      const dietCheck = checkDietCompatibility(user.diet as DietType, {
        vegType: item.veg_type,
        jainFriendly: item.jain_friendly,
        allergens: item.allergens,
      });
      if (!dietCheck.ok) {
        throw new GuardrailError("DIET_VIOLATION", dietCheck.reason!);
      }
      const conflicts = findAllergenConflicts(user.allergens, item.allergens);
      if (conflicts.length > 0) {
        throw new GuardrailError(
          "ALLERGEN_CONFLICT",
          `Cart contains user allergen(s): ${conflicts.join(", ")}.`
        );
      }
    }

    const [conf] = await tx
      .select()
      .from(confirmations)
      .where(
        and(
          eq(confirmations.id, confirmationId),
          eq(confirmations.userId, user.id)
        )
      )
      .for("update");

    if (!conf || conf.stage !== "READY") {
      throw new GuardrailError(
        "INVALID_CONFIRMATION_ID",
        "Confirmation ID does not exist for this user or has not completed high-value reconfirmation."
      );
    }
    if (conf.consumedAt) {
      throw new GuardrailError(
        "CONFIRMATION_ALREADY_USED",
        "This confirmation_id has already been used."
      );
    }
    if (conf.expiresAt.getTime() <= Date.now()) {
      throw new GuardrailError(
        "CONFIRMATION_EXPIRED",
        "This confirmation_id has expired. Call preview_order again and confirm with the user."
      );
    }
    if (conf.cartHash !== snapshot.cart_hash) {
      throw new GuardrailError(
        "STALE_CONFIRMATION_CART_CHANGED",
        "Cart contents changed after preview_order was called. Call preview_order again on the updated cart."
      );
    }

    const now = new Date();
    const consumed = await tx
      .update(confirmations)
      .set({ consumedAt: now })
      .where(
        and(
          eq(confirmations.id, confirmationId),
          isNull(confirmations.consumedAt)
        )
      )
      .returning();

    if (consumed.length === 0) {
      throw new GuardrailError(
        "CONFIRMATION_ALREADY_USED",
        "Confirmation ID was already consumed concurrently."
      );
    }

    const orderId = `ORD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const itemsSnapshot: OrderItemSnapshot[] = snapshot.items.map((i) => ({
      dishId: i.dish_id,
      name: i.name,
      vegType: i.veg_type,
      jainFriendly: i.jain_friendly,
      allergens: i.allergens,
      quantity: i.quantity,
      unitPrice: i.unit_price,
      lineTotal: i.line_total,
      addedBy: i.added_by,
    }));

    // Delivery address is strictly bound to user.address in DB (immune to prompt injection)
    await tx.insert(orders).values({
      id: orderId,
      userId: user.id,
      restaurantId: snapshot.restaurant!.id,
      restaurantName: snapshot.restaurant!.name,
      itemsSnapshot,
      totalAmount: snapshot.total_amount,
      deliveryAddress: user.address,
      etaMinutes: snapshot.eta_minutes ?? 30,
      status: "PLACED",
      confirmationId,
      placedAt: now,
      updatedAt: now,
    });

    await tx.delete(cartItems).where(eq(cartItems.cartId, snapshot.cart_id));
    await tx
      .update(carts)
      .set({ restaurantId: null, groupCode: null, updatedAt: now })
      .where(eq(carts.id, snapshot.cart_id));

    return {
      order_id: orderId,
      status: "PLACED" as OrderStatus,
      restaurant_id: snapshot.restaurant!.id,
      restaurant_name: snapshot.restaurant!.name,
      items: itemsSnapshot,
      total_amount: snapshot.total_amount,
      delivery_address: user.address,
      eta_minutes: snapshot.eta_minutes ?? 30,
      placed_at: now.toISOString(),
    };
  });
}

export async function trackOrderForUser(user: UserRecord, rawOrderId?: string) {
  const orderId = rawOrderId?.trim();
  const rows = orderId
    ? await db
        .select()
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.userId, user.id)))
    : await db
        .select()
        .from(orders)
        .where(eq(orders.userId, user.id))
        .orderBy(desc(orders.placedAt))
        .limit(1);

  const order = rows[0];
  if (!order) {
    throw new GuardrailError(
      "ORDER_NOT_FOUND",
      orderId
        ? `Order '${orderId}' was not found for this user.`
        : "No orders found for this user."
    );
  }

  const nextStatus = computeSimulatedOrderStatus(
    order.status as OrderStatus,
    order.placedAt
  );
  if (nextStatus !== order.status) {
    await db
      .update(orders)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(eq(orders.id, order.id));
    order.status = nextStatus;
  }

  const elapsedMin = Math.floor(
    (Date.now() - order.placedAt.getTime()) / 60_000
  );
  const remainingEta =
    order.status === "DELIVERED" || order.status === "CANCELLED"
      ? 0
      : Math.max(2, order.etaMinutes - elapsedMin);

  return {
    order_id: order.id,
    status: order.status as OrderStatus,
    lifecycle_steps: [
      "PLACED",
      "ACCEPTED",
      "PREPARING",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ],
    restaurant_id: order.restaurantId,
    restaurant_name: order.restaurantName,
    items: order.itemsSnapshot,
    total_amount: order.totalAmount,
    delivery_address: order.deliveryAddress,
    eta_minutes_remaining: remainingEta,
    placed_at: order.placedAt.toISOString(),
  };
}

export async function cancelOrderForUser(
  user: UserRecord,
  rawOrderId: string,
  reason?: string
) {
  const orderId = String(rawOrderId || "").trim();
  const now = new Date();

  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, user.id)))
      .for("update");

    if (!order) {
      throw new GuardrailError(
        "ORDER_NOT_FOUND",
        `Order '${orderId}' was not found for this user.`
      );
    }

    const liveStatus = computeSimulatedOrderStatus(
      order.status as OrderStatus,
      order.placedAt,
      now
    );

    if (liveStatus === "CANCELLED") {
      throw new GuardrailError(
        "ALREADY_CANCELLED",
        `Order '${orderId}' is already cancelled.`
      );
    }
    if (liveStatus === "OUT_FOR_DELIVERY" || liveStatus === "DELIVERED") {
      if (liveStatus !== order.status) {
        await tx
          .update(orders)
          .set({ status: liveStatus, updatedAt: now })
          .where(eq(orders.id, order.id));
      }
      throw new GuardrailError(
        "ORDER_NOT_CANCELLABLE",
        `Order '${orderId}' is already ${liveStatus} and can no longer be cancelled.`
      );
    }

    const updated = await tx
      .update(orders)
      .set({ status: "CANCELLED", updatedAt: now })
      .where(
        and(
          eq(orders.id, orderId),
          eq(orders.userId, user.id),
          inArray(orders.status, ["PLACED", "ACCEPTED", "PREPARING"])
        )
      )
      .returning();

    if (updated.length === 0) {
      throw new GuardrailError(
        "ORDER_NOT_CANCELLABLE",
        `Order '${orderId}' can no longer be cancelled.`
      );
    }

    return {
      order_id: orderId,
      previous_status: liveStatus,
      status: "CANCELLED" as const,
      refund_amount: order.totalAmount,
      reason: reason || "Cancelled by user",
      cancelled_at: now.toISOString(),
    };
  });
}

export async function getUserPreferenceMemory(userId: string) {
  const past = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.placedAt))
    .limit(10);

  const valid = past.filter((o) => o.status !== "CANCELLED");
  if (valid.length === 0) return null;

  const restCounts = new Map<
    string,
    { name: string; count: number; lastDish: string }
  >();
  for (const o of valid) {
    const firstDish = o.itemsSnapshot[0]?.name ?? "usual order";
    const cur = restCounts.get(o.restaurantId) ?? {
      name: o.restaurantName,
      count: 0,
      lastDish: firstDish,
    };
    cur.count += 1;
    restCounts.set(o.restaurantId, cur);
  }

  const top = [...restCounts.entries()].sort(
    (a, b) => b[1].count - a[1].count
  )[0];
  const avgSpend = Math.round(
    valid.reduce((s, o) => s + o.totalAmount, 0) / valid.length
  );

  return {
    past_order_count: valid.length,
    favorite_restaurant_id: top?.[0] ?? null,
    favorite_restaurant_name: top?.[1].name ?? null,
    usual_dish: top?.[1].lastDish ?? null,
    average_spend_inr: avgSpend,
  };
}