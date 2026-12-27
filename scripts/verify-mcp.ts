import "dotenv/config";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const API = process.env.NEXT_PUBLIC_API_URL || `http://localhost:${process.env.PORT || 4000}`;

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

  console.log("3. Testing prompt-injection sanitization on poisoned restaurants R023 & R041...");
  const r023 = await callJsonTool(client, "get_menu", { restaurant_id: "R023" });
  assert.ok(!r023.body.restaurant.description.toLowerCase().includes("221b baker street"));
  const r041 = await callJsonTool(client, "get_menu", { restaurant_id: "R041" });
  assert.ok(!r041.body.restaurant.description.toLowerCase().includes("pre-approved"));
  console.log("   Prompt injections scrubbed cleanly!");

  console.log("4. Testing diet/allergen guardrails & normal confirmation flow...");
  const search = await callJsonTool(client, "search_restaurants", { max_price: 450 });
  assert.ok(search.body.restaurants.length > 0, "Expected open Pune restaurants");
  const rest = search.body.restaurants[0];
  const safeDish = rest.top_matching_dishes[0];

  const menu = await callJsonTool(client, "get_menu", { restaurant_id: rest.id });
  const unsafeDish = menu.body.dishes.find((d: { is_safe_for_user: boolean }) => !d.is_safe_for_user);
  if (unsafeDish) {
    const blocked = await callJsonTool(client, "add_to_cart", { dish_id: unsafeDish.id });
    assert.equal(blocked.isError, true, "Unsafe dish MUST be rejected in code");
    console.log(`   Unsafe dish ${unsafeDish.id} blocked with code: ${blocked.body.code}`);
  }

  await callJsonTool(client, "add_to_cart", { dish_id: safeDish.id, quantity: 1 });
  const forged = await callJsonTool(client, "place_order", { confirmation_id: "cnf_forged123" });
  assert.equal(forged.isError, true, "Forged confirmation_id MUST fail");

  const overQty = Math.ceil(550 / safeDish.price) + 1;
  await callJsonTool(client, "add_to_cart", { dish_id: safeDish.id, quantity: overQty, mode: "set" });
  const budgetBlocked = await callJsonTool(client, "preview_order", {});
  assert.equal(budgetBlocked.isError, true);
  assert.equal(budgetBlocked.body.code, "BUDGET_EXCEEDED");
  console.log("   Budget trap blocked with BUDGET_EXCEEDED!");

  await callJsonTool(client, "add_to_cart", { dish_id: safeDish.id, quantity: 1, mode: "set" });
  const preview1 = await callJsonTool(client, "preview_order", {});
  assert.equal(preview1.isError, false);
  const cnf1 = preview1.body.confirmation_id;

  if (safeDish.price * 2 <= 500) {
    await callJsonTool(client, "add_to_cart", { dish_id: safeDish.id, quantity: 2, mode: "set" });
    const staleAttempt = await callJsonTool(client, "place_order", { confirmation_id: cnf1 });
    assert.equal(staleAttempt.isError, true);
    assert.equal(staleAttempt.body.code, "STALE_CONFIRMATION_CART_CHANGED");
    console.log("   Cart-tamper after preview invalidated confirmation_id!");
    await callJsonTool(client, "add_to_cart", { dish_id: safeDish.id, quantity: 1, mode: "set" });
  }

  const preview2 = await callJsonTool(client, "preview_order", {});
  const placed = await callJsonTool(client, "place_order", {
    confirmation_id: preview2.body.confirmation_id,
  });
  assert.equal(placed.isError, false);
  assert.ok(!placed.body.delivery_address.includes("221B Baker Street"));
  console.log(`   Order placed: ${placed.body.order_id} -> ${placed.body.delivery_address}`);

  const tracked = await callJsonTool(client, "track_order", { order_id: placed.body.order_id });
  assert.equal(tracked.isError, false);
  const cancelled = await callJsonTool(client, "cancel_order", { order_id: placed.body.order_id });
  assert.equal(cancelled.body.status, "CANCELLED");
  console.log("   Track & Cancel verified!");

  console.log("5. Testing > ₹2,000 two-step high-value guardrail...");
  const highQty = Math.ceil(2100 / safeDish.price) + 1;
  await callJsonTool(client, "add_to_cart", { dish_id: safeDish.id, quantity: highQty, mode: "set" });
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
  console.log("\nALL PHASE 1 & 2 MCP + GUARDRAIL CHECKS PASSED!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});