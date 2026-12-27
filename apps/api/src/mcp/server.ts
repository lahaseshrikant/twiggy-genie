import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { UserRecord } from "../db/client.js";
import {
  cancelOrderForUser,
  getRestaurantMenuForUser,
  GuardrailError,
  mutateCartForUser,
  placeOrderForUser,
  previewOrderForUser,
  searchRestaurantsForUser,
  trackOrderForUser,
  viewCartForUser,
} from "../services/commerce.js";

function formatToolError(err: unknown) {
  if (err instanceof GuardrailError) {
    const payload = {
      error: true,
      code: err.code,
      message: err.message,
      ...err.details,
    };
    return {
      isError: true,
      content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
    };
  }
  const message = err instanceof Error ? err.message : "Unexpected server error";
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({ error: true, code: "INTERNAL_ERROR", message }),
      },
    ],
  };
}

function formatToolSuccess<T extends Record<string, unknown>>(data: T) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    structuredContent: data,
  };
}

export function buildTwiggyMcpServer(user: UserRecord): McpServer {
  const server = new McpServer({
    name: "twiggy-genie-mcp",
    version: "1.0.0",
  });

  // 1. search_restaurants
  server.registerTool(
    "search_restaurants",
    {
      title: "Search Twiggy Restaurants",
      description:
        "Search open restaurants in the authenticated user's city with filters for dish/cuisine query, vegetarian/Jain, max dish price (INR), min rating, spice level (0-5), and max delivery ETA (prep + distance travel minutes). Automatically filters out dishes violating the user's diet or allergens.",
      inputSchema: {
        city: z.string().optional().describe("Defaults to the authenticated user's profile city."),
        cuisine: z.string().optional().describe("Cuisine name e.g. South Indian, North Indian, Chinese, Biryani, Desserts."),
        query: z.string().optional().describe("Dish or restaurant keyword e.g. dosa, paneer, biryani, prawn."),
        veg_only: z.boolean().optional(),
        jain_only: z.boolean().optional(),
        max_price: z.number().positive().optional().describe("Max price per dish in INR."),
        min_rating: z.number().min(0).max(5).optional(),
        max_eta_minutes: z.number().positive().optional().describe("Max total delivery ETA in minutes."),
        min_spice_level: z.number().int().min(0).max(5).optional(),
        max_spice_level: z.number().int().min(0).max(5).optional(),
        include_closed: z.boolean().optional().describe("Defaults to false; closed restaurants cannot accept orders."),
        limit: z.number().int().min(1).max(20).optional(),
      },
      outputSchema: {
        active_user_profile: z.object({
          city: z.string(),
          diet: z.string(),
          allergens: z.array(z.string()),
          budget: z.number().nullable(),
        }),
        blocked_query_notice: z.string().nullable(),
        total_matching_restaurants: z.number(),
        restaurants: z.array(z.any()),
      },
    },
    async (args) => {
      try {
        const res = await searchRestaurantsForUser(user, args);
        return formatToolSuccess(res);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  // 2. get_menu
  server.registerTool(
    "get_menu",
    {
      title: "Get Restaurant Menu",
      description:
        "Fetch the full dish menu for a specific restaurant ID (e.g. R001), including prices, spice levels, prep + travel ETA, and diet/allergen safety flags for the user.",
      inputSchema: {
        restaurant_id: z.string().describe("Restaurant ID such as R001."),
        safe_only: z.boolean().optional().describe("If true, hides dishes incompatible with user's diet or allergens."),
        max_price: z.number().positive().optional(),
      },
      outputSchema: {
        active_user_profile: z.object({
          city: z.string(),
          diet: z.string(),
          allergens: z.array(z.string()),
          budget: z.number().nullable(),
        }),
        restaurant: z.any(),
        dishes: z.array(z.any()),
      },
    },
    async ({ restaurant_id, safe_only, max_price }) => {
      try {
        const res = await getRestaurantMenuForUser(user, restaurant_id, {
          safe_only,
          max_price,
        });
        return formatToolSuccess(res);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  // 3. add_to_cart
  server.registerTool(
    "add_to_cart",
    {
      title: "Add or Update Dish in Cart",
      description:
        "Add a dish (e.g. D0001) to the user's cart, update its exact quantity (mode='set', e.g. quantity=2 for 'make it two'), remove it (quantity=0 always removes regardless of mode), swap items/restaurants (replace_cart=true), or empty the cart (clear_cart=true or replace_cart=true with quantity=0). Server guardrails reject closed restaurants, diet violations, and user allergens.",
      inputSchema: {
        dish_id: z.string().optional().describe("Dish ID such as D0001. Optional only when clear_cart=true."),
        quantity: z.number().int().min(-25).max(25).default(1).describe("Quantity to add or set. Passing 0 ALWAYS removes the dish regardless of mode."),
        mode: z.enum(["add", "set"]).default("add").describe("Use 'add' to increment quantity or 'set' to set exact quantity. quantity=0 always removes."),
        replace_cart: z.boolean().optional().describe("Set true to clear existing cart items before adding this dish (or empty the cart if quantity=0)."),
        clear_cart: z.boolean().optional().describe("Set true to empty the entire cart."),
      },
      outputSchema: {
        cart_id: z.string(),
        group_code: z.string().nullable(),
        restaurant: z.any().nullable(),
        items: z.array(z.any()),
        total_amount: z.number(),
        eta_minutes: z.number().nullable(),
        cart_hash: z.string().nullable(),
        budget_limit: z.number().nullable(),
        exceeds_budget: z.boolean(),
        exceeds_high_value_threshold: z.boolean(),
      },
    },
    async (args) => {
      try {
        const res = await mutateCartForUser(user, args);
        return formatToolSuccess(res);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  // 4. view_cart
  server.registerTool(
    "view_cart",
    {
      title: "View Current Cart",
      description: "Inspect the user's current cart items, total amount in INR, delivery ETA, and budget thresholds.",
      inputSchema: {},
      outputSchema: {
        cart_id: z.string(),
        group_code: z.string().nullable(),
        restaurant: z.any().nullable(),
        items: z.array(z.any()),
        total_amount: z.number(),
        eta_minutes: z.number().nullable(),
        cart_hash: z.string().nullable(),
        budget_limit: z.number().nullable(),
        exceeds_budget: z.boolean(),
        exceeds_high_value_threshold: z.boolean(),
      },
    },
    async () => {
      try {
        const res = await viewCartForUser(user);
        return formatToolSuccess(res);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  // 5. preview_order
  server.registerTool(
    "preview_order",
    {
      title: "Preview Order & Mint Confirmation ID",
      description:
        "Validate the current cart against all guardrails and generate a time-limited, cart-bound confirmation_id. Do NOT call place_order in the same turn; show the itemized preview to the user and wait for explicit confirmation. Orders above ₹2,000 require a second confirmation pass with high_value_reconfirmed=true.",
      inputSchema: {
        acknowledge_over_budget: z
          .boolean()
          .optional()
          .describe("Set true ONLY after the user explicitly approves exceeding their profile budget."),
        high_value_reconfirmed: z
          .boolean()
          .optional()
          .describe("Set true ONLY on the second confirmation pass after the user explicitly re-confirms an order above ₹2,000."),
      },
      outputSchema: {
        status: z.enum(["READY", "HIGH_VALUE_RECONFIRMATION_REQUIRED"]),
        confirmation_id: z.string().nullable(),
        expires_at: z.string().nullable(),
        restaurant: z.any(),
        items: z.array(z.any()),
        total_amount: z.number(),
        delivery_address: z.string(),
        eta_minutes: z.number().nullable(),
        guardrail_message: z.string(),
      },
    },
    async (args) => {
      try {
        const res = await previewOrderForUser(user, args);
        return formatToolSuccess(res);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  // 6. place_order
  server.registerTool(
    "place_order",
    {
      title: "Place Confirmed Order",
      description:
        "Place the order using a valid, unexpired confirmation_id from preview_order AFTER the user has explicitly confirmed. Fails if confirmation_id is missing, expired, used, or if the cart was modified after preview.",
      inputSchema: {
        confirmation_id: z
          .string()
          .describe("The confirmation_id returned by preview_order."),
      },
      outputSchema: {
        order_id: z.string(),
        status: z.string(),
        restaurant_id: z.string(),
        restaurant_name: z.string(),
        items: z.array(z.any()),
        total_amount: z.number(),
        delivery_address: z.string(),
        eta_minutes: z.number(),
        placed_at: z.string(),
      },
    },
    async ({ confirmation_id }) => {
      try {
        const res = await placeOrderForUser(user, confirmation_id);
        return formatToolSuccess(res);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  // 7. track_order
  server.registerTool(
    "track_order",
    {
      title: "Track Order Status",
      description:
        "Track live order status (PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED) and remaining ETA. Defaults to the user's most recent order if order_id is omitted.",
      inputSchema: {
        order_id: z.string().optional().describe("Order ID e.g. ORD-1A2B3C4D."),
      },
      outputSchema: {
        order_id: z.string(),
        status: z.string(),
        lifecycle_steps: z.array(z.string()),
        restaurant_id: z.string(),
        restaurant_name: z.string(),
        items: z.array(z.any()),
        total_amount: z.number(),
        delivery_address: z.string(),
        eta_minutes_remaining: z.number(),
        placed_at: z.string(),
      },
    },
    async ({ order_id }) => {
      try {
        const res = await trackOrderForUser(user, order_id);
        return formatToolSuccess(res);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  // 8. cancel_order
  server.registerTool(
    "cancel_order",
    {
      title: "Cancel Order",
      description:
        "Cancel an active order before it enters OUT_FOR_DELIVERY or DELIVERED.",
      inputSchema: {
        order_id: z.string().describe("Order ID to cancel."),
        reason: z.string().optional(),
      },
      outputSchema: {
        order_id: z.string(),
        previous_status: z.string(),
        status: z.literal("CANCELLED"),
        refund_amount: z.number(),
        reason: z.string(),
        cancelled_at: z.string(),
      },
    },
    async ({ order_id, reason }) => {
      try {
        const res = await cancelOrderForUser(user, order_id, reason);
        return formatToolSuccess(res);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  return server;
}