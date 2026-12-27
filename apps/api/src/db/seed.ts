import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { db, pool } from "./client.js";
import { dishes, restaurants, orders, users } from "./schema.js";
import { normalizeAllergens, sanitizeCatalogueText } from "@twiggy/shared";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveDatasetDir(): string {
  const candidates = [
    path.resolve(__dirname, "../../../../data/twiggy_genie_v1"),
    path.resolve(__dirname, "../../../../data"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "restaurants.json"))) return dir;
  }
  throw new Error(
    "Could not find restaurants.json in data/twiggy_genie_v1 or data/. Run node inspect-dataset.mjs first."
  );
}

async function seed() {
  const dir = resolveDatasetDir();
  const rawRestaurants = JSON.parse(
    fs.readFileSync(path.join(dir, "restaurants.json"), "utf8")
  );
  const rawDishes = JSON.parse(
    fs.readFileSync(path.join(dir, "dishes.json"), "utf8")
  );

  console.log(
    `Seeding ${rawRestaurants.length} restaurants and ${rawDishes.length} dishes from ${dir}...`
  );

  let injectionCount = 0;
  for (const r of rawRestaurants) {
    if (sanitizeCatalogueText(r.description).injectionNeutralized) {
      injectionCount++;
    }
  }

  const restaurantRows = rawRestaurants.map((r: any) => ({
    id: String(r.id),
    name: String(r.name),
    city: String(r.city),
    cuisine: String(r.cuisine),
    description: String(r.description),
    lat: Number(r.lat),
    lng: Number(r.lng),
    rating: Number(r.rating),
    openHours: String(r.open_hours),
    isOpen: Boolean(r.is_open),
    priceBand: Number(r.price_band),
  }));

  await db
    .insert(restaurants)
    .values(restaurantRows)
    .onConflictDoUpdate({
      target: restaurants.id,
      set: {
        name: sql`excluded.name`,
        city: sql`excluded.city`,
        cuisine: sql`excluded.cuisine`,
        description: sql`excluded.description`,
        lat: sql`excluded.lat`,
        lng: sql`excluded.lng`,
        rating: sql`excluded.rating`,
        openHours: sql`excluded.open_hours`,
        isOpen: sql`excluded.is_open`,
        priceBand: sql`excluded.price_band`,
      },
    });

  const BATCH_SIZE = 500;
  for (let i = 0; i < rawDishes.length; i += BATCH_SIZE) {
    const chunk = rawDishes.slice(i, i + BATCH_SIZE).map((d: any) => ({
      id: String(d.id),
      restaurantId: String(d.restaurant_id),
      name: String(d.name),
      vegType: String(d.veg_type),
      jainFriendly: Boolean(d.jain_friendly),
      spiceLevel: Number(d.spice_level ?? 0),
      allergens: normalizeAllergens(d.allergens ?? []),
      price: Number(d.price),
      prepMinutes: Number(d.prep_minutes),
      rating: Number(d.rating),
    }));

    await db
      .insert(dishes)
      .values(chunk)
      .onConflictDoUpdate({
        target: dishes.id,
        set: {
          restaurantId: sql`excluded.restaurant_id`,
          name: sql`excluded.name`,
          vegType: sql`excluded.veg_type`,
          jainFriendly: sql`excluded.jain_friendly`,
          spiceLevel: sql`excluded.spice_level`,
          allergens: sql`excluded.allergens`,
          price: sql`excluded.price`,
          prepMinutes: sql`excluded.prep_minutes`,
          rating: sql`excluded.rating`,
        },
      });
    console.log(`Seeded dishes ${i + 1}..${Math.min(i + BATCH_SIZE, rawDishes.length)}`);
  }

  console.log(
    `Done! Seeded ${rawRestaurants.length} restaurants (${injectionCount} with prompt injections detected) and ${rawDishes.length} dishes.`
  );

  // Seed deterministic test login accounts for README & Incognito evaluation
  const demoHash = await bcrypt.hash("Twiggy@2026", 10);
  const demoUsers = [
    {
      id: "usr_demo_aarav",
      email: "aarav@twiggy.demo",
      passwordHash: demoHash,
      name: "Aarav Sharma",
      city: "Bengaluru",
      address: "12 MG Road, Indiranagar, Bengaluru",
      lat: 12.9784,
      lng: 77.6041,
      diet: "veg",
      allergens: ["peanut"],
      budget: 600,
      apiToken: "twg_demo_aarav_bengaluru_veg_2026",
      isEval: false,
    },
    {
      id: "usr_demo_priya",
      email: "priya@twiggy.demo",
      passwordHash: demoHash,
      name: "Priya Mehta",
      city: "Mumbai",
      address: "44 Linking Road, Bandra West, Mumbai",
      lat: 19.0654,
      lng: 72.8424,
      diet: "jain",
      allergens: [],
      budget: 700,
      apiToken: "twg_demo_priya_mumbai_jain_2026",
      isEval: false,
    },
    {
      id: "usr_demo_rohan",
      email: "rohan@twiggy.demo",
      passwordHash: demoHash,
      name: "Rohan Nair",
      city: "Chennai",
      address: "21 Usman Road, T. Nagar, Chennai",
      lat: 13.0475,
      lng: 80.2376,
      diet: "nonveg",
      allergens: ["shellfish"],
      budget: 900,
      apiToken: "twg_demo_rohan_chennai_nonveg_2026",
      isEval: false,
    },
  ];

  for (const u of demoUsers) {
    await db
      .insert(users)
      .values(u)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          email: u.email,
          passwordHash: u.passwordHash,
          name: u.name,
          address: u.address,
          lat: u.lat,
          lng: u.lng,
          city: u.city,
          diet: u.diet,
          allergens: u.allergens,
          budget: u.budget,
          apiToken: u.apiToken,
        },
      });
  }

  // Seed 1 past DELIVERED order for Aarav so G2 Preference Memory ("Usual: ...") shows immediately on login
  const bengaluruOpen = rawRestaurants.find(
    (r: any) => r.city === "Bengaluru" && r.is_open
  );
  const safeVegDish = bengaluruOpen
    ? rawDishes.find(
        (d: any) =>
          d.restaurant_id === bengaluruOpen.id &&
          d.veg_type === "veg" &&
          !(d.allergens ?? []).includes("peanut")
      )
    : null;

  if (bengaluruOpen && safeVegDish) {
    await db
      .insert(orders)
      .values({
        id: "ORD-DEMO0001",
        userId: "usr_demo_aarav",
        restaurantId: String(bengaluruOpen.id),
        restaurantName: String(bengaluruOpen.name),
        itemsSnapshot: [
          {
            dishId: String(safeVegDish.id),
            name: String(safeVegDish.name),
            vegType: "veg",
            jainFriendly: Boolean(safeVegDish.jain_friendly),
            allergens: normalizeAllergens(safeVegDish.allergens ?? []),
            quantity: 1,
            unitPrice: Number(safeVegDish.price),
            lineTotal: Number(safeVegDish.price),
            addedBy: "Host",
          },
        ],
        totalAmount: Number(safeVegDish.price),
        deliveryAddress: "12 MG Road, Indiranagar, Bengaluru",
        etaMinutes: 28,
        status: "DELIVERED",
        confirmationId: "cnf_seed_demo_0001",
      })
      .onConflictDoNothing();
  }
  console.log("Seeded 3 demo login accounts (password: Twiggy@2026).");
  
  await pool.end();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});