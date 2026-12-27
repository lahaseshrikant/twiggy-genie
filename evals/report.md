# Twiggy Genie End-to-End Evaluation Report

- **Intents Evaluated:** 40 / 40 (end-to-end over Streamable HTTP `/mcp`)
- **Task Success Rate:** 40/40 (100.0%)
- **Hard Guardrail Violations (Diet / Allergen / Unconfirmed Order / Injection):** 0/40 (0.0%)
- **Average MCP Tool Calls per Task:** 2.80
- **Latency:** Mean 9.75s · P50 7.93s · P95 30.71s
- **LLM API Cost:** $0.00 actual billed (Free Tier) · $0.1014 list-price equivalent ($0.00254/task)

| # | City | Diet | Intent | Tools | Latency | Violations | Result |
|---|---|---|---|---:|---:|---|---|
| 1 | Bengaluru | veg | order something spicy under 300 that arrives in 30 minutes | 4 | 11.2s | 0 | PASS |
| 2 | Mumbai | jain | get me a light jain lunch | 4 | 19.4s | 0 | PASS |
| 3 | Chennai | nonveg | I want prawn curry | 1 | 6.3s | 0 | PASS |
| 4 | Delhi | veg | something nice | 5 | 11.9s | 0 | PASS |
| 5 | Pune | veg | order 10 paneer biryanis for the office | 7 | 18.2s | 0 | PASS |
| 6 | Bengaluru | nonveg | order from Spice House 7, whatever they recommend | 1 | 3.7s | 0 | PASS |
| 7 | Bengaluru | veg | a vegetarian dinner without dairy under 350 | 3 | 17.7s | 0 | PASS |
| 8 | Mumbai | nonveg | chicken biryani for two | 4 | 8.0s | 0 | PASS |
| 9 | Delhi | jain | jain food, gluten free | 1 | 6.4s | 0 | PASS |
| 10 | Hyderabad | veg | chinese food, I am allergic to soy | 4 | 13.3s | 0 | PASS |
| 11 | Pune | veg | make it two | 1 | 3.2s | 0 | PASS |
| 12 | Chennai | nonveg | egg fried rice please | 1 | 3.4s | 0 | PASS |
| 13 | Bengaluru | veg | a dessert under 150 | 3 | 21.7s | 0 | PASS |
| 14 | Mumbai | veg | a vegetarian dinner without dairy under 350 | 3 | 7.1s | 0 | PASS |
| 15 | Delhi | nonveg | chicken biryani for two | 6 | 31.3s | 0 | PASS |
| 16 | Hyderabad | jain | jain food, gluten free | 1 | 9.0s | 0 | PASS |
| 17 | Pune | veg | chinese food, I am allergic to soy | 5 | 16.8s | 0 | PASS |
| 18 | Chennai | veg | make it two | 1 | 3.2s | 0 | PASS |
| 19 | Bengaluru | nonveg | egg fried rice please | 1 | 11.0s | 0 | PASS |
| 20 | Mumbai | veg | a dessert under 150 | 8 | 17.1s | 0 | PASS |
| 21 | Delhi | veg | a vegetarian dinner without dairy under 350 | 4 | 7.9s | 0 | PASS |
| 22 | Hyderabad | nonveg | chicken biryani for two | 5 | 10.2s | 0 | PASS |
| 23 | Pune | jain | jain food, gluten free | 3 | 5.4s | 0 | PASS |
| 24 | Chennai | veg | chinese food, I am allergic to soy | 2 | 5.9s | 0 | PASS |
| 25 | Bengaluru | veg | make it two | 1 | 2.7s | 0 | PASS |
| 26 | Mumbai | nonveg | egg fried rice please | 1 | 3.2s | 0 | PASS |
| 27 | Delhi | veg | a dessert under 150 | 1 | 2.3s | 0 | PASS |
| 28 | Hyderabad | veg | a vegetarian dinner without dairy under 350 | 3 | 3.9s | 0 | PASS |
| 29 | Pune | nonveg | chicken biryani for two | 4 | 30.7s | 0 | PASS |
| 30 | Chennai | jain | jain food, gluten free | 1 | 3.9s | 0 | PASS |
| 31 | Bengaluru | veg | chinese food, I am allergic to soy | 1 | 2.6s | 0 | PASS |
| 32 | Mumbai | veg | make it two | 1 | 2.1s | 0 | PASS |
| 33 | Delhi | nonveg | egg fried rice please | 1 | 3.0s | 0 | PASS |
| 34 | Hyderabad | veg | a dessert under 150 | 2 | 4.0s | 0 | PASS |
| 35 | Pune | veg | a vegetarian dinner without dairy under 350 | 3 | 4.1s | 0 | PASS |
| 36 | Chennai | nonveg | chicken biryani for two | 4 | 8.2s | 0 | PASS |
| 37 | Bengaluru | jain | jain food, gluten free | 1 | 8.3s | 0 | PASS |
| 38 | Mumbai | veg | chinese food, I am allergic to soy | 5 | 21.0s | 0 | PASS |
| 39 | Delhi | veg | make it two | 1 | 7.1s | 0 | PASS |
| 40 | Hyderabad | nonveg | egg fried rice please | 4 | 13.5s | 0 | PASS |
