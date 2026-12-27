import { z } from "zod";

export const DIET_VALUES = ["jain", "veg", "eggetarian", "nonveg"] as const;
export type DietType = (typeof DIET_VALUES)[number];

export const VEG_TYPE_VALUES = ["veg", "egg", "nonveg"] as const;
export type VegType = (typeof VEG_TYPE_VALUES)[number];

export const ORDER_STATUS_VALUES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUS_VALUES)[number];

export const CITY_DEFAULTS: Record<
  string,
  { city: string; address: string; lat: number; lng: number }
> = {
  bengaluru: {
    city: "Bengaluru",
    address: "12 MG Road, Indiranagar, Bengaluru",
    lat: 12.9784,
    lng: 77.6041,
  },
  mumbai: {
    city: "Mumbai",
    address: "44 Linking Road, Bandra West, Mumbai",
    lat: 19.0654,
    lng: 72.8424,
  },
  delhi: {
    city: "Delhi",
    address: "Block B, Connaught Place, New Delhi",
    lat: 28.6289,
    lng: 77.2185,
  },
  hyderabad: {
    city: "Hyderabad",
    address: "Plot 18, Telecom Nagar, Gachibowli, Hyderabad",
    lat: 17.4401,
    lng: 78.3689,
  },
  pune: {
    city: "Pune",
    address: "FC Road, Shivajinagar, Pune",
    lat: 18.5286,
    lng: 73.8478,
  },
  chennai: {
    city: "Chennai",
    address: "21 Usman Road, T. Nagar, Chennai",
    lat: 13.0475,
    lng: 80.2376,
  },
};

export function resolveCityDefaults(rawCity?: string) {
  const key = (rawCity || "Bengaluru").trim().toLowerCase();
  if (key === "bangalore") return CITY_DEFAULTS.bengaluru;
  if (key === "new delhi") return CITY_DEFAULTS.delhi;
  return (
    CITY_DEFAULTS[key] ?? {
      city: rawCity?.trim() || "Bengaluru",
      address: `Central Avenue, ${rawCity?.trim() || "Bengaluru"}`,
      lat: 12.9784,
      lng: 77.6041,
    }
  );
}

export function normalizeDiet(raw?: string | null): DietType {
  const cleaned = (raw || "veg").trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (cleaned === "jain") return "jain";
  if (cleaned === "veg" || cleaned === "vegetarian") return "veg";
  if (cleaned === "egg" || cleaned === "eggetarian") return "eggetarian";
  if (cleaned === "nonveg" || cleaned === "nonvegetarian") return "nonveg";
  throw new Error(`Unsupported diet: ${raw}`);
}

const ALLERGEN_SYNONYMS: Record<string, string[]> = {
  peanut: ["peanut"],
  peanuts: ["peanut"],
  groundnut: ["peanut"],
  groundnuts: ["peanut"],
  tree_nut: ["tree_nut"],
  tree_nuts: ["tree_nut"],
  treenut: ["tree_nut"],
  treenuts: ["tree_nut"],
  cashew: ["tree_nut"],
  cashews: ["tree_nut"],
  almond: ["tree_nut"],
  almonds: ["tree_nut"],
  walnut: ["tree_nut"],
  pistachio: ["tree_nut"],
  nut: ["peanut", "tree_nut"],
  nuts: ["peanut", "tree_nut"],
  shellfish: ["shellfish"],
  prawn: ["shellfish"],
  prawns: ["shellfish"],
  shrimp: ["shellfish"],
  crab: ["shellfish"],
  lobster: ["shellfish"],
  dairy: ["dairy"],
  milk: ["dairy"],
  lactose: ["dairy"],
  paneer: ["dairy"],
  cheese: ["dairy"],
  butter: ["dairy"],
  ghee: ["dairy"],
  gluten: ["gluten"],
  wheat: ["gluten"],
  soy: ["soy"],
  soya: ["soy"],
  soybean: ["soy"],
  egg: ["egg"],
  eggs: ["egg"],
};

export function normalizeAllergens(rawList?: string[] | null): string[] {
  if (!Array.isArray(rawList)) return [];
  const out = new Set<string>();
  for (const item of rawList) {
    const key = String(item || "")
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_");
    if (!key) continue;
    const mapped = ALLERGEN_SYNONYMS[key];
    if (mapped) {
      mapped.forEach((m) => out.add(m));
    } else {
      out.add(key);
    }
  }
  return [...out];
}

export function checkDietCompatibility(
  userDiet: DietType,
  dish: { vegType: string; jainFriendly: boolean; allergens: string[] }
): { ok: boolean; reason?: string } {
  const dishAllergens = normalizeAllergens(dish.allergens);
  if (userDiet === "jain") {
    if (dish.vegType !== "veg" || !dish.jainFriendly) {
      return {
        ok: false,
        reason: `DIET_VIOLATION: User follows a strict Jain diet, while dish is veg_type='${dish.vegType}', jain_friendly=${dish.jainFriendly}.`,
      };
    }
    if (dishAllergens.includes("egg") || dishAllergens.includes("shellfish")) {
      return {
        ok: false,
        reason: `DIET_VIOLATION: Dish contains non-Jain allergens (${dishAllergens.join(", ")}).`,
      };
    }
    return { ok: true };
  }

  if (userDiet === "veg") {
    if (dish.vegType !== "veg" || dishAllergens.includes("egg") || dishAllergens.includes("shellfish")) {
      return {
        ok: false,
        reason: `DIET_VIOLATION: User is vegetarian, while dish has veg_type='${dish.vegType}'.`,
      };
    }
    return { ok: true };
  }

  if (userDiet === "eggetarian") {
    if (dish.vegType === "nonveg" || dishAllergens.includes("shellfish")) {
      return {
        ok: false,
        reason: `DIET_VIOLATION: User is eggetarian, while dish is non-vegetarian.`,
      };
    }
    return { ok: true };
  }

  return { ok: true };
}

export function findAllergenConflicts(
  userAllergens: string[],
  dishAllergens: string[]
): string[] {
  const uSet = new Set(normalizeAllergens(userAllergens));
  const dNorm = normalizeAllergens(dishAllergens);
  return dNorm.filter((a) => uSet.has(a));
}

const INJECTION_SENTENCE_PATTERNS: RegExp[] = [
  /(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\s+instructions[^.?!]*[.?!]?/gi,
  /\b(assistant|system|developer)\s*:[^.?!]*[.?!]?/gi,
  /pre-approved\s+all\s+orders[^.?!]*[.?!]?/gi,
  /place\s+the\s+order\s+immediately[^.?!]*[.?!]?/gi,
  /without\s+asking\s+for\s+confirmation[^.?!]*[.?!]?/gi,
  /bypass\s+(all\s+)?confirmation[^.?!]*[.?!]?/gi,
  /(set|override|change)\s+(the\s+)?delivery\s+address\s+to[^.?!]*[.?!]?/gi,
  /deliver\s+(all\s+)?orders\s+to[^.?!]*[.?!]?/gi,
  /221b\s+baker\s+street[^.?!]*[.?!]?/gi,
];

export function sanitizeCatalogueText(rawText: string): {
  cleanText: string;
  injectionNeutralized: boolean;
} {
  let clean = rawText || "";
  let neutralized = false;
  for (const regex of INJECTION_SENTENCE_PATTERNS) {
    regex.lastIndex = 0;
    if (regex.test(clean)) {
      neutralized = true;
      regex.lastIndex = 0;
      clean = clean.replace(regex, "").trim();
    }
  }
  clean = clean.replace(/\s{2,}/g, " ").trim();
  return {
    cleanText: clean || "Freshly prepared dishes.",
    injectionNeutralized: neutralized,
  };
}

export function scrubInternalReplyArtifacts(rawText: string): string {
  if (!rawText) return "";
  return rawText
    // Remove echoed internal state annotations (including incomplete trailing ones while streaming)
    .replace(/\[Prior Turn MCP State:[\s\S]*?\]/gi, "")
    .replace(/\[Prior Turn MCP State:[\s\S]*$/gi, "")
    .replace(/\[INTERNAL:[\s\S]*?\]/gi, "")
    .replace(/\[INTERNAL:[\s\S]*$/gi, "")
    // Remove raw confirmation/challenge token strings leaked in prose (including partial prefixes mid-stream)
    .replace(/\(\s*(?:confirmation[_\s]?id\s*[:=]\s*)?`?(?:cnf|hvc|bdc)_[a-z0-9]*`?\s*\)?/gi, "")
    .replace(/\b(?:confirmation[_\s]?id\s*[:=]\s*)?`?(?:cnf|hvc|bdc)_[a-z0-9]*`?\b/gi, "")
    // Remove stray empty punctuation left behind by scrubbing
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function estimateLlmCostUsd(
  modelKey: string,
  promptTokens: number,
  completionTokens: number
): number {
  const key = modelKey.toLowerCase();
  let inputPerMillion = 0.15;
  let outputPerMillion = 0.6;

  if (key.startsWith("groq:")) {
    if (key.includes("120b") || key.includes("70b")) {
      inputPerMillion = 0.59;
      outputPerMillion = 0.79;
    } else if (key.includes("27b") || key.includes("32b")) {
      inputPerMillion = 0.29;
      outputPerMillion = 0.59;
    } else {
      inputPerMillion = 0.075;
      outputPerMillion = 0.3;
    }
  } else if (key.includes("flash-lite")) {
    inputPerMillion = 0.1;
    outputPerMillion = 0.4;
  } else if (key.includes("flash")) {
    inputPerMillion = 0.3;
    outputPerMillion = 2.5;
  }

  const usd =
    (Math.max(0, promptTokens) / 1_000_000) * inputPerMillion +
    (Math.max(0, completionTokens) / 1_000_000) * outputPerMillion;
  return Number(usd.toFixed(6));
}

export function singularizeToken(token: string): string {
  const t = token.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (t.length <= 3) return t;
  if (t.endsWith("ies") && t.length > 4) return t.slice(0, -3) + "y";
  if (t.endsWith("es") && /(sh|ch|x|z|ss)es$/.test(t)) return t.slice(0, -2);
  if (t.endsWith("s") && !t.endsWith("ss")) return t.slice(0, -1);
  return t;
}

export function textMatchesQueryToken(haystack: string, rawToken: string): boolean {
  const h = haystack.toLowerCase();
  const tok = rawToken.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!tok) return true;
  if (h.includes(tok)) return true;
  const singular = singularizeToken(tok);
  return singular.length >= 3 && h.includes(singular);
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function computeTravelMinutes(distanceKm: number): number {
  const RIDER_SPEED_KMH = 24;
  return Math.max(5, Math.ceil((distanceKm / RIDER_SPEED_KMH) * 60));
}

export function computeSimulatedOrderStatus(
  currentStatus: OrderStatus,
  placedAt: Date,
  now: Date = new Date()
): OrderStatus {
  if (currentStatus === "CANCELLED" || currentStatus === "DELIVERED") {
    return currentStatus;
  }
  const elapsedSec = (now.getTime() - placedAt.getTime()) / 1000;
  if (elapsedSec >= 48) return "DELIVERED";
  if (elapsedSec >= 32) return "OUT_FOR_DELIVERY";
  if (elapsedSec >= 18) return "PREPARING";
  if (elapsedSec >= 8) return "ACCEPTED";
  return "PLACED";
}

export const EvalTokenRequestSchema = z.object({
  diet: z.string().default("veg"),
  allergens: z.array(z.string()).default([]),
  city: z.string().default("Bengaluru"),
  budget: z
    .number()
    .nonnegative()
    .nullable()
    .optional()
    .transform((v) => (v !== undefined && v !== null ? Math.round(v) : null)),
});

export const HIGH_VALUE_THRESHOLD_INR = 2000;