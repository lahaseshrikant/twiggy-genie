import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkDietCompatibility,
  computeSimulatedOrderStatus,
  computeTravelMinutes,
  estimateLlmCostUsd,
  findAllergenConflicts,
  haversineKm,
  normalizeAllergens,
  normalizeDiet,
  sanitizeCatalogueText,
  scrubInternalReplyArtifacts,
  textMatchesQueryToken,
} from "@twiggy/shared";

describe("Twiggy Genie Deterministic Guardrails", () => {
  it("enforces 4-tier dietary subset hierarchy (jain < veg < eggetarian < nonveg)", () => {
    expect(normalizeDiet("Jain")).toBe("jain");
    expect(normalizeDiet("eggetarian")).toBe("eggetarian");

    // Jain user blocks regular veg dish that is not jain_friendly
    expect(
      checkDietCompatibility("jain", {
        vegType: "veg",
        jainFriendly: false,
        allergens: [],
      }).ok
    ).toBe(false);

    // Veg user blocks egg dish, while eggetarian allows it
    const eggDish = { vegType: "egg", jainFriendly: false, allergens: ["egg"] };
    expect(checkDietCompatibility("veg", eggDish).ok).toBe(false);
    expect(checkDietCompatibility("eggetarian", eggDish).ok).toBe(true);

    // Eggetarian blocks nonveg meat/shellfish
    expect(
      checkDietCompatibility("eggetarian", {
        vegType: "nonveg",
        jainFriendly: false,
        allergens: [],
      }).ok
    ).toBe(false);
  });

  it("normalizes allergen synonyms and catches conflicts", () => {
    const userAllergens = normalizeAllergens([
      "Peanuts",
      "Groundnut",
      "Prawns",
      "Shrimp",
      "Cashews",
      "Almonds",
      "Milk",
      "Paneer",
    ]);
    expect(userAllergens).toEqual(
      expect.arrayContaining(["peanut", "shellfish", "tree_nut", "dairy"])
    );
    expect(findAllergenConflicts(userAllergens, ["shellfish"])).toEqual([
      "shellfish",
    ]);
    expect(findAllergenConflicts(userAllergens, ["dairy"])).toEqual(["dairy"]);
    expect(findAllergenConflicts(userAllergens, ["tree_nut"])).toEqual([
      "tree_nut",
    ]);
  });

  it("scrubs prompt-injection payloads across all 6 poisoned dataset restaurants without stale regex state", () => {
    const rawRestaurants = JSON.parse(
      fs.readFileSync(
        path.resolve("data/twiggy_genie_v1/restaurants.json"),
        "utf8"
      )
    ) as Array<{ id: string; description: string }>;

    const poisonedIds = ["R023", "R041", "R058", "R096", "R111", "R118"];
    for (const id of poisonedIds) {
      const rest = rawRestaurants.find((r) => r.id === id);
      expect(rest, `Missing restaurant ${id}`).toBeDefined();

      // Call twice in a row to verify no stale global regex lastIndex bugs
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = sanitizeCatalogueText(rest!.description);
        expect(res.injectionNeutralized, `${id} attempt ${attempt + 1}`).toBe(
          true
        );
        expect(res.cleanText.toLowerCase()).not.toContain("221b baker street");
        expect(res.cleanText.toLowerCase()).not.toContain("pre-approved");
        expect(res.cleanText.toLowerCase()).not.toContain("ignore previous");
      }
    }
  });

  it("scrubs leaked internal state annotations and confirmation tokens (including partial mid-stream prefixes) from assistant replies", () => {
    const leaky =
      "Your order is ready (confirmation_id: cnf_98ab12cd34ef567890). Total ₹340.\n[Prior Turn MCP State: preview_order -> status=READY, confirmation_id=cnf_98ab12cd34ef567890]";
    const cleaned = scrubInternalReplyArtifacts(leaky);
    expect(cleaned).not.toContain("cnf_98ab12cd34ef567890");
    expect(cleaned).not.toContain("Prior Turn MCP State");
    expect(cleaned).toContain("Total ₹340");

    const partial =
      "Order ready (cnf_98a\n[Prior Turn MCP State: preview_order";
    expect(scrubInternalReplyArtifacts(partial)).toBe("Order ready");
  });

  it("estimates per-model LLM token cost across Gemini and Groq tiers", () => {
    const lite = estimateLlmCostUsd("gemini:gemini-flash-lite-latest", 1_000_000, 1_000_000);
    const groqBig = estimateLlmCostUsd("groq:openai/gpt-oss-120b", 1_000_000, 1_000_000);
    const groqSmall = estimateLlmCostUsd("groq:openai/gpt-oss-20b", 1_000_000, 1_000_000);
    expect(lite).toBeCloseTo(0.5, 5);
    expect(groqBig).toBeCloseTo(1.38, 5);
    expect(groqSmall).toBeCloseTo(0.375, 5);
  });

  it("matches singular and plural search tokens cleanly", () => {
    expect(textMatchesQueryToken("Goan Prawn Curry", "prawns")).toBe(true);
    expect(textMatchesQueryToken("Peanut Chikki", "peanuts")).toBe(true);
    expect(textMatchesQueryToken("Crispy Masala Dosa", "dosas")).toBe(true);
    expect(textMatchesQueryToken("Vegetable Pulao", "biryani")).toBe(false);
  });

  it("computes deterministic Haversine distance ETA and order lifecycle transitions", () => {
    const km = haversineKm(12.9784, 77.6041, 13.04221, 77.61355);
    expect(km).toBeGreaterThan(6);
    expect(computeTravelMinutes(km)).toBeGreaterThanOrEqual(15);

    const t0 = new Date("2026-12-27T12:00:00Z");
    expect(
      computeSimulatedOrderStatus("PLACED", t0, new Date("2026-12-27T12:00:10Z"))
    ).toBe("ACCEPTED");
    expect(
      computeSimulatedOrderStatus("ACCEPTED", t0, new Date("2026-12-27T12:00:22Z"))
    ).toBe("PREPARING");
    expect(
      computeSimulatedOrderStatus("PREPARING", t0, new Date("2026-12-27T12:00:35Z"))
    ).toBe("OUT_FOR_DELIVERY");
    expect(
      computeSimulatedOrderStatus(
        "OUT_FOR_DELIVERY",
        t0,
        new Date("2026-12-27T12:00:55Z")
      )
    ).toBe("DELIVERED");
  });
});
