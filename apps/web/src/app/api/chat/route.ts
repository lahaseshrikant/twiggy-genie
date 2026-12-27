import { NextRequest } from "next/server";
import { runGenieTurn, AgentHistoryMessage } from "@twiggy/shared/agent";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token) {
    return new Response(JSON.stringify({ error: "Missing Bearer token" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const body = (await req.json()) as {
    messages: AgentHistoryMessage[];
    userProfile?: any;
    preferenceMemory?: any;
  };

  const apiBase =
    process.env.API_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:4000";

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        controller.enqueue(encoder.encode(JSON.stringify(payload) + "\n"));
      };

      try {
        const result = await runGenieTurn({
          mcpBaseUrl: apiBase,
          bearerToken: token,
          messages: body.messages,
          userProfile: body.userProfile,
          preferenceMemory: body.preferenceMemory,
          onEvent: (ev) => send(ev),
        });

        // Stream reply chunks smoothly for readable progressive UI rendering (G1)
        const words = result.reply.split(/(\s+)/);
        let acc = "";
        for (let i = 0; i < words.length; i += 4) {
          acc += words.slice(i, i + 4).join("");
          send({ type: "text_delta", content: acc });
          await new Promise((r) => setTimeout(r, 14));
        }

        send({ type: "done", result });
      } catch (err) {
        send({
          type: "error",
          message: err instanceof Error ? err.message : "Chat failed",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}