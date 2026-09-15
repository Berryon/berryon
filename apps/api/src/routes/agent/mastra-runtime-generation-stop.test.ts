import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentMessages, agentRuns } from "../../db/schema";
import type { AgentModelSessionRequest } from "../../lib/agent-model/types";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { startAgentRun } from "./agent-run-persistence";
import type { MastraAgentLanguageModel } from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import { loadAgentMessagePage } from "./message-history";
import { buildAgentTools } from "./tools";

const mockSubmitGenerationTask = vi.fn().mockResolvedValue({
  id: "task-agent-v2-image",
  status: "queued",
});

vi.mock("../../lib/generation-task-service", async () => ({
  GenerationTaskSubmissionError: (await import("../../lib/generation-task-service-helpers"))
    .GenerationTaskSubmissionError,
  submitGenerationTask: (...args: unknown[]) => mockSubmitGenerationTask(...args),
}));

describe("Mastra asynchronous generation boundary", () => {
  let projectId = "";

  beforeEach(async () => {
    mockSubmitGenerationTask.mockClear();
    await cleanupDatabase();
    const user = await createTestUser({ id: "agent-v2-generation-user", credits: 1000 });
    projectId = (await createTestProject(user.id)).id;
  });

  it.each([false, true])(
    "ends the Agent turn after submission or paywall (blocked=%s)",
    async (blocked) => {
      const reason = {
        code: "SUBSCRIPTION_REQUIRED",
        modelId: "midjourney-v8.2",
        requiredTier: "pro",
      };
      if (blocked)
        mockSubmitGenerationTask.mockRejectedValueOnce(
          new GenerationTaskSubmissionError("Model requires pro", 402, reason.code, reason),
        );
      const { aiService } = createMockServices();
      const tools = (await buildAgentTools({ includeV2CanvasTools: true })).filter(
        (tool) => tool.name === "generate_image",
      );
      const request: AgentModelSessionRequest = {
        system: [{ text: "Use the required tool once." }],
        initialMessages: [{ role: "user", content: "Generate one red apple product image." }],
        tools,
        maxOutputTokens: 8192,
        disableParallelToolCalls: false,
        requiredToolName: "generate_image",
      };
      const { runId, userMessageId } = await startAgentRun({
        projectId,
        userId: "agent-v2-generation-user",
        model: "deepseek-v4-flash-vision-exp",
        selectedSkillId: null,
        userMessage: {
          text: "Generate one red apple product image.",
          content: [{ type: "text", content: "Generate one red apple product image." }],
        },
      });
      const model = new MastraLanguageModelV2Mock({
        doStream: {
          stream: streamParts([
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "message" },
            { type: "text-delta", id: "message", delta: "I'll generate the product image." },
            { type: "text-end", id: "message" },
            { type: "tool-input-start", id: "call-generate", toolName: "generate_image" },
            {
              type: "tool-input-delta",
              id: "call-generate",
              delta: JSON.stringify({
                prompt: "A retail-ready studio product image of one red apple.",
                artifactIntent: "red apple ecommerce product hero",
                numberOfImages: 1,
              }),
            },
            { type: "tool-input-end", id: "call-generate" },
            ...(blocked
              ? [
                  { type: "tool-input-start", id: "call-second", toolName: "generate_image" },
                  {
                    type: "tool-input-delta",
                    id: "call-second",
                    delta: JSON.stringify({
                      prompt: "A second product hero",
                      artifactIntent: "product hero",
                    }),
                  },
                  { type: "tool-input-end", id: "call-second" },
                ]
              : []),
            {
              type: "finish",
              finishReason: "tool-calls",
              usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
            },
          ]),
        },
      });

      const writeSSE = vi.fn(async () => undefined);
      await runMastraAgentRuntime({
        stream: { aborted: false, onAbort: vi.fn(), writeSSE },
        model: model as unknown as MastraAgentLanguageModel,
        identity: {
          provider: "deepseek",
          protocol: "openai-chat-completions",
          model: "deepseek-v4-flash-vision-exp",
        },
        request,
        runId,
        userMessageId,
        projectId,
        userId: "agent-v2-generation-user",
        userMessage: "Generate one red apple product image.",
        aiService,
      });

      expect(model.doStreamCalls).toHaveLength(1);
      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
      const [run] = await db
        .select({ status: agentRuns.status })
        .from(agentRuns)
        .where(eq(agentRuns.id, runId));
      const [assistant] = await db
        .select({ content: agentMessages.content })
        .from(agentMessages)
        .where(eq(agentMessages.role, "assistant"));
      expect(run.status).toBe(blocked ? "blocked" : "completed");
      if (blocked) {
        expect(writeSSE).toHaveBeenCalledWith({
          event: "done",
          data: JSON.stringify({ runId, status: "blocked", reason, limitReason: null }),
        });
        expect(assistant.content.some((segment) => segment.type === "generation_task")).toBe(false);
        expect(assistant.content.some((segment) => segment.type === "text")).toBe(false);
        const history = await loadAgentMessagePage(projectId, { direction: "older" });
        expect(history.messages.find((message) => message.role === "assistant")?.run).toEqual({
          runId,
          status: "blocked",
          reason,
        });
        return;
      }
      expect(assistant.content).toContainEqual(
        expect.objectContaining({ type: "generation_task", taskId: "task-agent-v2-image" }),
      );
    },
  );
});

function streamParts(parts: unknown[]): ReadableStream {
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });
}
