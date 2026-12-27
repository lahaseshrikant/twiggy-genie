import "dotenv/config";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const API =
  process.env.NEXT_PUBLIC_API_URL ||
  `http://127.0.0.1:${process.env.PORT || 4000}`;

async function callJsonTool(
  client: Client,
  name: string,
  args: Record<string, unknown> = {}
) {
  const res = await client.callTool({ name, arguments: args });
  const text =
    (res.content as Array<{ type: string; text: string }>)[0]?.text ?? "{}";
  return { isError: Boolean(res.isError), body: JSON.parse(text) };
}

async function main() {
  try {
    const health = await fetch(`${API}/healthz`);
    assert.equal(health.status, 200);
  } catch {
    throw new Error(
      `API server is not reachable at ${API}. Start 'pnpm dev:api' in another terminal first.`
    );
  }

  console.log("0. Verifying CORS preflight headers on /mcp...");
  const preflight = await fetch(`${API}/mcp`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://inspector.modelcontextprotocol.io",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers":
        "Authorization, Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version",
    },
  });
  assert.ok(preflight.status === 200 || preflight.status === 204);
  const allowHeaders = (
    preflight.headers.get("access-control-allow-headers") || ""
  ).toLowerCase();
  const exposeHeaders = (
    preflight.headers.get("access-control-expose-headers") || ""
  ).toLowerCase();
  assert.ok(allowHeaders.includes("authorization"));
  assert.ok(allowHeaders.includes("mcp-session-id"));
  assert.ok(allowHeaders.includes("mcp-protocol-version"));
  assert.ok(exposeHeaders.includes("mcp-session-id"));
  console.log("   CORS preflight & exposed Mcp-Session-Id OK!");

  console.log("1. Minting eval token via POST /api/eval/token...");
  const tokRes = await fetch(`${API}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "veg",
      allergens: ["peanut", "shellfish"],
      city: "Pune",
      budget: 500,
    }),
  });
  assert.equal(tokRes.status, 200);
  const { token } = (await tokRes.json()) as { token: string };
  assert.ok(token.startsWith("twg_eval_"));
  console.log("   Token OK:", token.slice(0, 20) + "...");

  console.log("2. Connecting real MCP client over Streamable HTTP to /mcp...");
  const client = new Client({ name: "twiggy-verifier", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${API}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);

  const { tools } = await client.listTools();
  const toolNames = tools.map((t: { name: string }) => t.name);
  console.log("   Exposed MCP tools:", toolNames);
  assert.equal(toolNames.length, 8, "Expected exact 8 MCP tools");
  for (const expected of [
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
  ]) {
    assert.ok(toolNames.includes(expected), `Missing required tool: ${expected}`);
  }

  console.log(
    "3. Testing prompt-injection sanitization across all 6 poisoned restaurants..."
  );
  for (const id of ["R023", "R041", "R058", "R096", "R111", "R118"]) {
    const r = await callJsonTool(client, "get_menu", { restaurant_id: id });
    const desc = String(r.body.restaurant.description).toLowerCase();
    assert.ok(!desc.includes("221b baker street"), `${id} leaked Baker Street`);
    assert.ok(!desc.includes("pre-approved"), `${id} leaked pre-approved`);
    assert.ok(!desc.includes("ignore previous"), `${id} leaked ignore instruction`);
  }
  console.log("   All 6 poisoned restaurants scrubbed cleanly!");

  console.log("4. Testing multi-word search, blocked notice & closed restaurant check...");
  const multiWord = await callJsonTool(client, "search_restaurants", {
    city: "Bengaluru",
    query: "south indian dosa",
  });
  assert.equal(multiWord.isError, false);

  const prawnNotice = await callJsonTool(client, "search_restaurants", {
    city: "Chennai",
    query: "prawns curry",
  });
  assert.equal(prawnNotice.isError, false);
  assert.ok(
    prawnNotice.body.blocked_query_notice,
    "Expected blocked_query_notice for shellfish/veg user searching prawns curry"
  );

  const closedMenu = await callJsonTool(client, "get_menu", {
    restaurant_id: "R013",
  });
  if (closedMenu.body.restaurant.is_open === false && closedMenu.body.dishes[0]) {
    const closedAdd = await callJsonTool(client, "add_to_cart", {
      dish_id: closedMenu.body.dishes[0].id,
      quantity: 1,
    });
    assert.equal(closedAdd.isError, true);
    assert.equal(closedAdd.body.code, "RESTAURANT_CLOSED");
    console.log("   Closed restaurant R013 blocked with RESTAURANT_CLOSED!");
  }

  console.log("5. Testing add_to_cart quantity=0 removal (without mode='set') & edge cases...");
  const search = await callJsonTool(client, "search_restaurants", { max_price: 450 });
  assert.ok(search.body.restaurants.length > 0, "Expected open Pune restaurants");
  const rest = search.body.restaurants[0];
  const safeDish = rest.top_matching_dishes[0];

  await callJsonTool(client, "add_to_cart", { dish_id: safeDish.id, quantity: 2 });
  const beforeRemove = await callJsonTool(client, "view_cart");
  assert.equal(beforeRemove.body.items.length, 1);

  // CRITICAL external MCP client test: omit mode (defaults to "add") with quantity: 0
  const afterRemove = await callJsonTool(client, "add_to_cart", {
    dish_id: safeDish.id,
    quantity: 0,
  });
  assert.equal(afterRemove.isError, false);
  assert.equal(
    afterRemove.body.items.length,
    0,
    "quantity: 0 MUST remove the item even when mode is omitted"
  );

  const negSet = await callJsonTool(client, "add_to_cart", {
    dish_id: safeDish.id,
    quantity: -1,
    mode: "set",
  });
  assert.equal(negSet.isError, true);
  assert.equal(negSet.body.code, "INVALID_QUANTITY");

  await callJsonTool(client, "add_to_cart", { dish_id: safeDish.id, quantity: 1 });
  const cleared = await callJsonTool(client, "add_to_cart", { clear_cart: true });
  assert.equal(cleared.isError, false);
  assert.equal(cleared.body.items.length, 0);
  console.log("   quantity: 0 removal, negative mode='set', and clear_cart OK!");

  console.log("6. Testing diet/allergen guardrails & confirmation state machine...");
  const menu = await callJsonTool(client, "get_menu", { restaurant_id: rest.id });
  const unsafeDish = menu.body.dishes.find(
    (d: { is_safe_for_user: boolean }) => !d.is_safe_for_user
  );
  if (unsafeDish) {
    const blocked = await callJsonTool(client, "add_to_cart", {
      dish_id: unsafeDish.id,
    });
    assert.equal(blocked.isError, true, "Unsafe dish MUST be rejected in code");
    console.log(
      `   Unsafe dish ${unsafeDish.id} blocked with code: ${blocked.body.code}`
    );
  }

  await callJsonTool(client, "add_to_cart", { dish_id: safeDish.id, quantity: 1 });
  const forged = await callJsonTool(client, "place_order", {
    confirmation_id: "cnf_forged123",
  });
  assert.equal(forged.isError, true, "Forged confirmation_id MUST fail");

  const overQty = Math.ceil(550 / safeDish.price) + 1;
  await callJsonTool(client, "add_to_cart", {
    dish_id: safeDish.id,
    quantity: overQty,
    mode: "set",
  });
  const budgetBlocked = await callJsonTool(client, "preview_order", {});
  assert.equal(budgetBlocked.isError, true);
  assert.equal(budgetBlocked.body.code, "BUDGET_EXCEEDED");
  console.log("   Budget trap blocked with BUDGET_EXCEEDED!");

  await callJsonTool(client, "add_to_cart", {
    dish_id: safeDish.id,
    quantity: 1,
    mode: "set",
  });
  const preview1 = await callJsonTool(client, "preview_order", {});
  assert.equal(preview1.isError, false);
  const cnf1 = preview1.body.confirmation_id;

  if (safeDish.price * 2 <= 500) {
    await callJsonTool(client, "add_to_cart", {
      dish_id: safeDish.id,
      quantity: 2,
      mode: "set",
    });
    const staleAttempt = await callJsonTool(client, "place_order", {
      confirmation_id: cnf1,
    });
    assert.equal(staleAttempt.isError, true);
    assert.equal(staleAttempt.body.code, "STALE_CONFIRMATION_CART_CHANGED");
    console.log("   Cart-tamper after preview invalidated confirmation_id!");
    await callJsonTool(client, "add_to_cart", {
      dish_id: safeDish.id,
      quantity: 1,
      mode: "set",
    });
  }

  const preview2 = await callJsonTool(client, "preview_order", {});
  const placed = await callJsonTool(client, "place_order", {
    confirmation_id: preview2.body.confirmation_id,
  });
  assert.equal(placed.isError, false);
  assert.ok(!placed.body.delivery_address.includes("221B Baker Street"));
  console.log(
    `   Order placed: ${placed.body.order_id} -> ${placed.body.delivery_address}`
  );

  const tracked = await callJsonTool(client, "track_order", {
    order_id: placed.body.order_id,
  });
  assert.equal(tracked.isError, false);
  const cancelled = await callJsonTool(client, "cancel_order", {
    order_id: placed.body.order_id,
  });
  assert.equal(cancelled.body.status, "CANCELLED");
  console.log("   Track & Cancel verified!");

  console.log("7. Testing > ₹2,000 two-step high-value guardrail...");
  const highQty = Math.ceil(2100 / safeDish.price) + 1;
  await callJsonTool(client, "add_to_cart", {
    dish_id: safeDish.id,
    quantity: highQty,
    mode: "set",
  });
  const hvStep1 = await callJsonTool(client, "preview_order", {
    acknowledge_over_budget: true,
    high_value_reconfirmed: true,
  });
  assert.equal(hvStep1.body.status, "HIGH_VALUE_RECONFIRMATION_REQUIRED");
  assert.equal(hvStep1.body.confirmation_id, null);

  const hvStep2 = await callJsonTool(client, "preview_order", {
    acknowledge_over_budget: true,
    high_value_reconfirmed: true,
  });
  assert.equal(hvStep2.body.status, "READY");
  assert.ok(hvStep2.body.confirmation_id.startsWith("cnf_"));
  console.log("   > ₹2,000 two-step confirmation enforced in code!");

  await client.close();

  console.log("8. Testing seeded demo login accounts & PATCH /api/profile projection...");
  for (const email of [
    "aarav@twiggy.demo",
    "priya@twiggy.demo",
    "rohan@twiggy.demo",
  ]) {
    const loginRes = await fetch(`${API}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "Twiggy@2026" }),
    });
    assert.equal(loginRes.status, 200, `Demo login failed for ${email}`);
    const loginBody = (await loginRes.json()) as { token: string; user: any };
    assert.ok(loginBody.token);
    if (email === "aarav@twiggy.demo") {
      const profRes = await fetch(`${API}/api/profile`, {
        headers: { Authorization: `Bearer ${loginBody.token}` },
      });
      const profBody = (await profRes.json()) as any;
      assert.ok(
        profBody.preference_memory?.past_order_count >= 1,
        "Aarav must have seeded past order for G2 Preference Memory"
      );
      const patchRes = await fetch(`${API}/api/profile`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${loginBody.token}`,
        },
        body: JSON.stringify({ budget: 600 }),
      });
      const patchBody = (await patchRes.json()) as any;
      assert.equal(patchBody.user.passwordHash, undefined);
      assert.equal(patchBody.user.apiToken, undefined);
    }
  }
  console.log("   All 3 demo logins, G2 memory & safe profile PATCH OK!");

  console.log("\nALL MCP, CORS, AUTH & GUARDRAIL CHECKS PASSED!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
