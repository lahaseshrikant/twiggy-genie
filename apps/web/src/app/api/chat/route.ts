import { NextRequest } from "next/server";
import { scrubInternalReplyArtifacts } from "@twiggy/shared";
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

  let body: {
    messages: AgentHistoryMessage[];
    userProfile?: any;
    preferenceMemory?: any;
  };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON request body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const apiBase =
    process.env.API_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:4000";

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

        const cleanReply = scrubInternalReplyArtifacts(result.reply);

        // Only emit text_delta fallback if provider did not stream live SSE tokens
        if (!result.streamedText && cleanReply) {
          send({ type: "text_delta", content: cleanReply });
        }

        send({
          type: "done",
          result: {
            ...result,
            reply: cleanReply,
          },
        });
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
      "X-Accel-Buffering": "no",
    },
  });
}
