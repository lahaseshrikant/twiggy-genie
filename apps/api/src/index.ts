import crypto from "node:crypto";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import { desc, eq } from "drizzle-orm";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  EvalTokenRequestSchema,
  normalizeAllergens,
  normalizeDiet,
  resolveCityDefaults,
} from "@twiggy/shared";
import { db, UserRecord } from "./db/client.js";
import { carts, orders, restaurants, users } from "./db/schema.js";
import { buildTwiggyMcpServer } from "./mcp/server.js";
import {
  getRestaurantMenuForUser,
  getUserPreferenceMemory,
  GuardrailError,
  mutateCartForUser,
  searchRestaurantsForUser,
  trackOrderForUser,
  viewCartForUser,
} from "./services/commerce.js";

const app = express();
const corsOptions: cors.CorsOptions = {
  origin: "*",
  methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Authorization",
    "Content-Type",
    "Accept",
    "Mcp-Session-Id",
    "MCP-Protocol-Version",
  ],
  exposedHeaders: ["Mcp-Session-Id"],
};
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(express.json({ limit: "2mb" }));

// Clean JSON error handler for malformed request bodies
app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
  if (err?.type === "entity.parse.failed") {
    res.status(400).json({ error: "Invalid JSON payload" });
    return;
  }
  next(err);
});

function toPublicUser(u: UserRecord) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    city: u.city,
    address: u.address,
    diet: u.diet,
    allergens: u.allergens,
    budget: u.budget,
  };
}

declare global {
  namespace Express {
    interface Request {
      user?: UserRecord;
    }
  }
}

function parseOptionalBudget(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error("Budget must be a finite non-negative number");
  }
  return Math.round(num);
}

async function resolveUserByToken(token: string): Promise<UserRecord | null> {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.apiToken, token));
  return user ?? null;
}

async function requireBearerUser(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

  if (!token) {
    res.status(401).json({ error: "Missing Authorization: Bearer <token>" });
    return;
  }

  const user = await resolveUserByToken(token);
  if (!user) {
    res.status(401).json({ error: "Invalid or expired Bearer token" });
    return;
  }

  req.user = user;
  next();
}

// EventSource cannot attach custom Authorization headers, so SSE allows ?token= exclusively here.
async function requireSseBearerOrQueryUser(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ")
    ? header.slice(7).trim()
    : (req.query.token as string | undefined)?.trim() || "";

  if (!token) {
    res.status(401).json({ error: "Missing Authorization: Bearer <token>" });
    return;
  }

  const user = await resolveUserByToken(token);
  if (!user) {
    res.status(401).json({ error: "Invalid or expired Bearer token" });
    return;
  }

  req.user = user;
  next();
}

// Zero-DB health endpoint to keep Render warm without waking Neon unnecessarily
app.get("/healthz", (_req, res) => {
  res.json({ ok: true, service: "twiggy-genie-api", timestamp: new Date().toISOString() });
});

// REQUIRED AUTOMATED GRADER CONTRACT: POST /api/eval/token
app.post("/api/eval/token", async (req, res) => {
  try {
    const parsed = EvalTokenRequestSchema.parse(req.body ?? {});
    const diet = normalizeDiet(parsed.diet);
    const allergens = normalizeAllergens(parsed.allergens);
    const cityDefaults = resolveCityDefaults(parsed.city);
    const id = `usr_${crypto.randomUUID()}`;
    const token = `twg_eval_${crypto.randomBytes(20).toString("hex")}`;

    await db.insert(users).values({
      id,
      email: `${id}@eval.twiggy.local`,
      name: `Eval User (${cityDefaults.city})`,
      city: cityDefaults.city,
      address: cityDefaults.address,
      lat: cityDefaults.lat,
      lng: cityDefaults.lng,
      diet,
      allergens,
      budget: parsed.budget ?? null,
      apiToken: token,
      isEval: true,
    });

    res.status(200).json({ token });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid eval profile";
    res.status(400).json({ error: message });
  }
});

// M1 Auth: Signup, Login, Profile read & update
app.post("/api/auth/signup", async (req, res) => {
  try {
    const { email, password, name, city, address, diet, allergens, budget } =
      req.body ?? {};
    if (!email || !password) {
      res.status(400).json({ error: "email and password are required" });
      return;
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: "Please enter a valid email address" });
      return;
    }
    if (String(password).length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters" });
      return;
    }
    const parsedBudget = parseOptionalBudget(budget);
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.email, cleanEmail));
    if (existing.length > 0) {
      res.status(409).json({ error: "Email already registered" });
      return;
    }

    const cityDefaults = resolveCityDefaults(city);
    const passwordHash = await bcrypt.hash(String(password), 10);
    const token = `twg_usr_${crypto.randomBytes(20).toString("hex")}`;
    const id = `usr_${crypto.randomUUID()}`;

    const [created] = await db
      .insert(users)
      .values({
        id,
        email: cleanEmail,
        passwordHash,
        name: String(name || cleanEmail.split("@")[0]).trim(),
        city: cityDefaults.city,
        address: String(address || "").trim() || cityDefaults.address,
        lat: cityDefaults.lat,
        lng: cityDefaults.lng,
        diet: normalizeDiet(diet || "veg"),
        allergens: normalizeAllergens(Array.isArray(allergens) ? allergens : []),
        budget: parsedBudget,
        apiToken: token,
        isEval: false,
      })
      .returning();

    res.status(201).json({
      token,
      user: toPublicUser(created),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Signup failed" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  const cleanEmail = String(email || "").trim().toLowerCase();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, cleanEmail));

  if (!user || !user.passwordHash) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  const ok = await bcrypt.compare(String(password || ""), user.passwordHash);
  if (!ok) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  res.json({
    token: user.apiToken,
    user: toPublicUser(user),
  });
});

app.get("/api/profile", requireBearerUser, async (req, res) => {
  const u = req.user!;
  const memory = await getUserPreferenceMemory(u.id);
  res.json({
    user: toPublicUser(u),
    preference_memory: memory,
  });
});

app.patch("/api/profile", requireBearerUser, async (req, res) => {
  try {
    const u = req.user!;
    const { city, address, diet, allergens, budget, name } = req.body ?? {};
    const cityDefaults = city ? resolveCityDefaults(String(city)) : null;

    if (allergens !== undefined && !Array.isArray(allergens)) {
      res.status(400).json({ error: "allergens must be an array of strings" });
      return;
    }
    const parsedBudget =
      budget === undefined ? u.budget : parseOptionalBudget(budget);

    const [updated] = await db
      .update(users)
      .set({
        name: name !== undefined ? String(name).trim() || u.name : u.name,
        city: cityDefaults ? cityDefaults.city : u.city,
        address:
          address !== undefined
            ? String(address).trim() || u.address
            : cityDefaults
              ? cityDefaults.address
              : u.address,
        lat: cityDefaults ? cityDefaults.lat : u.lat,
        lng: cityDefaults ? cityDefaults.lng : u.lng,
        diet: diet !== undefined ? normalizeDiet(String(diet)) : u.diet,
        allergens:
          allergens !== undefined ? normalizeAllergens(allergens) : u.allergens,
        budget: parsedBudget,
      })
      .where(eq(users.id, u.id))
      .returning();

    res.json({ user: toPublicUser(updated) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Update failed" });
  }
});

// Commerce REST endpoints (for Live Cart Panel, Group Orders & Order History)
app.get("/api/restaurants", requireBearerUser, async (req, res) => {
  const data = await searchRestaurantsForUser(req.user!, {
    city: req.query.city as string | undefined,
    cuisine: req.query.cuisine as string | undefined,
    query: req.query.query as string | undefined,
    veg_only: req.query.veg_only === "true",
    jain_only: req.query.jain_only === "true",
    max_price: req.query.max_price ? Number(req.query.max_price) : undefined,
    min_rating: req.query.min_rating ? Number(req.query.min_rating) : undefined,
    max_eta_minutes: req.query.max_eta_minutes
      ? Number(req.query.max_eta_minutes)
      : undefined,
    min_spice_level: req.query.min_spice_level
      ? Number(req.query.min_spice_level)
      : undefined,
    max_spice_level: req.query.max_spice_level
      ? Number(req.query.max_spice_level)
      : undefined,
  });
  res.json(data);
});

app.get("/api/restaurants/:id/menu", requireBearerUser, async (req, res) => {
  try {
    const data = await getRestaurantMenuForUser(
      req.user!,
      String(req.params.id)
    );
    res.json(data);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : "Not found" });
  }
});

app.get("/api/cart", requireBearerUser, async (req, res) => {
  res.json(await viewCartForUser(req.user!));
});

app.post("/api/cart/items", requireBearerUser, async (req, res) => {
  try {
    const cart = await mutateCartForUser(req.user!, req.body);
    res.json(cart);
  } catch (err) {
    const status = err instanceof GuardrailError ? 422 : 400;
    res.status(status).json({
      error: err instanceof Error ? err.message : "Cart update failed",
      code: err instanceof GuardrailError ? err.code : "BAD_REQUEST",
    });
  }
});

app.get("/api/orders", requireBearerUser, async (req, res) => {
  const list = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, req.user!.id))
    .orderBy(desc(orders.placedAt))
    .limit(15);

  const hydrated = await Promise.all(
    list.map((o) => trackOrderForUser(req.user!, o.id))
  );
  res.json({ orders: hydrated });
});

// G3: Live Order Tracking SSE Stream
app.get("/api/orders/:id/events", requireSseBearerOrQueryUser, async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const sendUpdate = async () => {
    try {
      const tracked = await trackOrderForUser(
        req.user!,
        String(req.params.id)
      );
      res.write(`data: ${JSON.stringify(tracked)}\n\n`);
      if (tracked.status === "DELIVERED" || tracked.status === "CANCELLED") {
        clearInterval(timer);
        res.end();
      }
    } catch (err) {
      res.write(
        `event: error\ndata: ${JSON.stringify({ message: "Order lookup failed" })}\n\n`
      );
      clearInterval(timer);
      res.end();
    }
  };

  await sendUpdate();
  const timer = setInterval(sendUpdate, 4000);
  req.on("close", () => clearInterval(timer));
});

// Bonus: Shared Group Order Link Creation & Friend Item Addition
app.post("/api/cart/group", requireBearerUser, async (req, res) => {
  const snapshot = await viewCartForUser(req.user!);
  let restaurantId = snapshot.restaurant?.id ?? null;

  if (!restaurantId && req.body?.restaurant_id) {
    const requestedId = String(req.body.restaurant_id).trim().toUpperCase();
    const [rest] = await db
      .select()
      .from(restaurants)
      .where(eq(restaurants.id, requestedId));
    if (!rest) {
      res.status(404).json({ error: "Selected restaurant not found." });
      return;
    }
    if (!rest.isOpen) {
      res.status(422).json({
        error: `${rest.name} is currently closed and cannot start a group order.`,
      });
      return;
    }
    if (rest.city.toLowerCase() !== req.user!.city.toLowerCase()) {
      res.status(422).json({
        error: `${rest.name} is in ${rest.city}, outside your profile city (${req.user!.city}).`,
      });
      return;
    }
    restaurantId = rest.id;
  }

  if (!restaurantId) {
    res.status(400).json({
      error:
        "Add a dish or select an open restaurant before creating a group order link.",
    });
    return;
  }

  const code =
    snapshot.group_code ||
    `GRP-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  await db
    .update(carts)
    .set({ groupCode: code, restaurantId, updatedAt: new Date() })
    .where(eq(carts.id, snapshot.cart_id));
  res.json({ group_code: code });
});

app.get("/api/group/:code", async (req, res) => {
  const [cart] = await db
    .select()
    .from(carts)
    .where(eq(carts.groupCode, String(req.params.code)));
  if (!cart) {
    res.status(404).json({ error: "Group order not found" });
    return;
  }
  const [host] = await db
    .select()
    .from(users)
    .where(eq(users.id, cart.userId));
  if (!host) {
    res.status(404).json({ error: "Group order host not found" });
    return;
  }
  const snapshot = await viewCartForUser(host);
  const menu = snapshot.restaurant
    ? await getRestaurantMenuForUser(host, snapshot.restaurant.id, {
        safe_only: true,
      })
    : null;
  const starterRestaurants = !snapshot.restaurant
    ? (await searchRestaurantsForUser(host, { limit: 6 })).restaurants
    : [];
  res.json({
    host_name: host.name,
    host_city: host.city,
    host_diet: host.diet,
    host_allergens: host.allergens,
    cart: snapshot,
    available_menu: menu,
    available_restaurants: starterRestaurants,
  });
});

app.post("/api/group/:code/items", async (req, res) => {
  try {
    const [cart] = await db
      .select()
      .from(carts)
      .where(eq(carts.groupCode, String(req.params.code)));
    if (!cart) {
      res.status(404).json({ error: "Group order not found" });
      return;
    }
    const [host] = await db
      .select()
      .from(users)
      .where(eq(users.id, cart.userId));
    if (!host) {
      res.status(404).json({ error: "Group order host not found" });
      return;
    }

    const mode: "add" | "set" = req.body?.mode === "set" ? "set" : "add";
    const qty = Number(req.body?.quantity ?? 1);
    if (!Number.isFinite(qty) || !Number.isInteger(qty)) {
      res.status(400).json({ error: "Quantity must be a whole integer." });
      return;
    }
    if (mode === "add" && qty < 1) {
      res.status(400).json({
        error: "Use mode='set' with quantity=0 to remove a dish you added.",
      });
      return;
    }
    if (mode === "set" && qty < 0) {
      res.status(400).json({ error: "Quantity cannot be negative." });
      return;
    }

    const friendName =
      String(req.body?.friend_name || "Friend").trim().slice(0, 30) || "Friend";
    const requestedDishId = String(req.body?.dish_id || "").trim().toUpperCase();

    // Prevent unauthenticated friends from modifying or removing another diner's or host's dishes
    if (mode === "set" || qty === 0) {
      const snapshot = await viewCartForUser(host);
      const existing = snapshot.items.find(
        (i) => i.dish_id.toUpperCase() === requestedDishId
      );
      if (!existing) {
        res.status(404).json({ error: "Dish is not in this group cart." });
        return;
      }
      if (existing.added_by.toLowerCase() !== friendName.toLowerCase()) {
        res.status(403).json({
          error: `Only ${existing.added_by} can edit or remove ${existing.name}.`,
        });
        return;
      }
    }

    const updated = await mutateCartForUser(host, {
      dish_id: req.body?.dish_id,
      quantity: qty,
      mode,
      added_by: friendName,
    });
    res.json(updated);
  } catch (err) {
    res.status(422).json({
      error: err instanceof Error ? err.message : "Failed to add group item",
      code: err instanceof GuardrailError ? err.code : "BAD_REQUEST",
    });
  }
});

// M3: Remote Streamable HTTP MCP Endpoint (/mcp) — Stateless, Per-User Bearer Auth
app.post("/mcp", requireBearerUser, async (req, res) => {
  const mcpServer = buildTwiggyMcpServer(req.user!);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on("close", () => {
    void transport.close();
    void mcpServer.close();
  });

  try {
    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("MCP transport error:", err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal MCP server error" },
        id: null,
      });
    }
  }
});

// Per MCP Streamable HTTP stateless spec, return 405 on GET/DELETE so clients don't hang on idle SSE
app.get("/mcp", (_req, res) => {
  res.setHeader("Allow", "POST");
  res.status(405).json({ error: "Method Not Allowed: Stateless Streamable HTTP accepts POST" });
});

app.delete("/mcp", (_req, res) => {
  res.setHeader("Allow", "POST");
  res.status(405).json({ error: "Method Not Allowed: Stateless Streamable HTTP has no sessions" });
});

const PORT = Number(process.env.PORT || 4000);
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Twiggy Genie Commerce + MCP Server listening on http://127.0.0.1:${PORT}`);
  console.log(`MCP Endpoint: http://127.0.0.1:${PORT}/mcp`);
});