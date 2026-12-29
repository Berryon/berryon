import { createHash } from "node:crypto";
import OpenAI from "openai";
import { desktopClient } from "../desktop-cloud-client";
import { withLocalImages } from "./local-image-inline";
import type { AgentImageResolver } from "./remote-image-retry";
import { createAgentModelTurn } from "./stream-turn-queue";
import type { AgentModelAdapter, AgentTextMessage } from "./types";

function message({ role, content }: AgentTextMessage): OpenAI.Chat.ChatCompletionMessageParam {
  if (typeof content === "string") return { role, content };
  if (role === "assistant")
    return { role, content: content.map((p) => (p.type === "text" ? p.text : "")).join("") };
  return {
    role,
    content: content.map((p) =>
      p.type === "text" ? p : { type: "image_url", image_url: { url: p.url } },
    ),
  };
}
export function desktopChatAdapter(resolveImage?: AgentImageResolver): AgentModelAdapter {
  const { llmFetch, llmBase } = desktopClient();
  const client = new OpenAI({
    baseURL: llmBase,
    apiKey: "desktop",
    maxRetries: 0,
    fetch: resolveImage ? withLocalImages(llmFetch, resolveImage) : llmFetch,
  });
  const model = "berryon-agent";
  return {
    identity: { provider: "berryon", protocol: "openai-chat-completions", model },
    createSession(request) {
      const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
        { role: "system", content: request.system.map((s) => s.text).join("\n") },
        ...request.initialMessages.map(message),
      ];
      return {
        streamTurn(input) {
          return createAgentModelTurn(async (emit) => {
            for (const tool of input.toolResults ?? [])
              messages.push({ role: "tool", tool_call_id: tool.toolCallId, content: tool.content });
            if (input.userMessage) messages.push({ role: "user", content: input.userMessage });
            messages.push(...(input.userMessages ?? []).map(message));
            const started = Date.now();
            let firstChunkMs: number | null = null;
            const stream = client.chat.completions.stream(
              {
                model,
                messages,
                max_tokens: request.maxOutputTokens,
                ...(request.tools.length
                  ? {
                      tools: request.tools.map((t) => ({
                        type: "function" as const,
                        function: {
                          name: t.name,
                          description: t.description,
                          parameters: t.inputSchema,
                        },
                      })),
                      parallel_tool_calls: !request.disableParallelToolCalls,
                    }
                  : {}),
                ...(request.requiredToolName
                  ? {
                      tool_choice: {
                        type: "function" as const,
                        function: { name: request.requiredToolName },
                      },
                    }
                  : {}),
              },
              { signal: input.signal },
            );
            stream.on("content", (delta) => {
              firstChunkMs ??= Date.now() - started;
              emit(delta);
            });
            const result = await stream.finalChatCompletion();
            const { message: reply, finish_reason: reason } = result.choices[0];
            messages.push(reply);
            return {
              finishReason:
                reason === "length"
                  ? "max_tokens"
                  : reason === "stop" || reason === "tool_calls"
                    ? reason
                    : "other",
              providerFinishReason: reason,
              toolCalls: (reply.tool_calls ?? []).flatMap((t) =>
                t.type === "function"
                  ? [
                      {
                        toolCallId: t.id,
                        name: t.function.name,
                        input: JSON.parse(t.function.arguments),
                      },
                    ]
                  : [],
              ),
              usage: result.usage
                ? {
                    inputTokens: result.usage.prompt_tokens,
                    outputTokens: result.usage.completion_tokens,
                  }
                : null,
              timing: { firstChunkMs, totalMs: Date.now() - started },
              requestHash: createHash("sha256")
                .update(JSON.stringify(messages.slice(0, -1)))
                .digest("hex"),
            };
          });
        },
      };
    },
  };
}
