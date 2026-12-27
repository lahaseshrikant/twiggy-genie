import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email").unique(),
    passwordHash: text("password_hash"),
    name: text("name").notNull(),
    city: text("city").notNull(),
    address: text("address").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    diet: text("diet").notNull(), // jain | veg | eggetarian | nonveg
    allergens: jsonb("allergens").$type<string[]>().notNull().default([]),
    budget: integer("budget"), // nullable if unset on eval profile
    apiToken: text("api_token").notNull().unique(),
    isEval: boolean("is_eval").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("users_api_token_idx").on(t.apiToken)]
);

export const restaurants = pgTable(
  "restaurants",
  {
    id: text("id").primaryKey(), // R001..R120
    name: text("name").notNull(),
    city: text("city").notNull(),
    cuisine: text("cuisine").notNull(),
    description: text("description").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    rating: doublePrecision("rating").notNull(),
    openHours: text("open_hours").notNull(),
    isOpen: boolean("is_open").notNull(),
    priceBand: integer("price_band").notNull(),
  },
  (t) => [index("restaurants_city_idx").on(t.city)]
);

export const dishes = pgTable(
  "dishes",
  {
    id: text("id").primaryKey(), // D0001..D3000
    restaurantId: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    vegType: text("veg_type").notNull(), // veg | egg | nonveg
    jainFriendly: boolean("jain_friendly").notNull(),
    spiceLevel: integer("spice_level").notNull(), // 0..5
    allergens: jsonb("allergens").$type<string[]>().notNull().default([]),
    price: integer("price").notNull(),
    prepMinutes: integer("prep_minutes").notNull(),
    rating: doublePrecision("rating").notNull(),
  },
  (t) => [index("dishes_restaurant_idx").on(t.restaurantId)]
);

export const carts = pgTable("carts", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").references(() => restaurants.id),
  groupCode: text("group_code").unique(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const cartItems = pgTable(
  "cart_items",
  {
    id: text("id").primaryKey(),
    cartId: text("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    dishId: text("dish_id")
      .notNull()
      .references(() => dishes.id),
    quantity: integer("quantity").notNull(),
    addedBy: text("added_by").notNull().default("Host"),
  },
  (t) => [index("cart_items_cart_idx").on(t.cartId)]
);

export const confirmations = pgTable(
  "confirmations",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    cartHash: text("cart_hash").notNull(),
    totalAmount: integer("total_amount").notNull(),
    stage: text("stage").notNull(), // BUDGET_CHALLENGE | HIGH_VALUE_CHALLENGE | READY
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("confirmations_user_idx").on(t.userId)]
);

export interface OrderItemSnapshot {
  dishId: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  allergens: string[];
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  addedBy: string;
}

export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    restaurantId: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id),
    restaurantName: text("restaurant_name").notNull(),
    itemsSnapshot: jsonb("items_snapshot").$type<OrderItemSnapshot[]>().notNull(),
    totalAmount: integer("total_amount").notNull(),
    deliveryAddress: text("delivery_address").notNull(),
    etaMinutes: integer("eta_minutes").notNull(),
    status: text("status").notNull(), // PLACED | ACCEPTED | PREPARING | OUT_FOR_DELIVERY | DELIVERED | CANCELLED
    confirmationId: text("confirmation_id").notNull().unique(),
    placedAt: timestamp("placed_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("orders_user_idx").on(t.userId)]
);