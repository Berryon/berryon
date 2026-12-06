import "./output-review.test-support";
import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentRuns, aiImages } from "../../db/schema";
import type { AgentModelAdapter, AgentModelToolCall } from "../../lib/agent-model/types";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { startAgentRun } from "./agent-run-persistence";
import { runAgentRuntime } from "./agent-runtime";
import { createAgentSteeringController } from "./agent-steering-controller";
import { acceptAgentSteering } from "./agent-steering-persistence";
import { buildAgentTools } from "./tools";

const submit = vi.fn().mockResolvedValue({ id: "fixture-generation", status: "queued" });
vi.mock("../../lib/generation-task-service", async () => ({
  GenerationTaskSubmissionError: (await import("../../lib/generation-task-service-helpers"))
    .GenerationTaskSubmissionError,
  submitGenerationTask: (...args: unknown[]) => submit(...args),
}));
beforeEach(() => submit.mockClear());

it.each([
  { name: "style alone", retry: ["style"], accepted: false },
  { name: "two aliases of the same R2 object", retry: ["style", "style-alias"], accepted: false },
  {
    name: "unrelated replacement of a known image",
    retry: ["subject", "another"],
    accepted: false,
  },
  { name: "corrected target with known style", retry: ["subject", "style-alias"], accepted: true },
  { name: "user steering to independent generation", retry: [], accepted: true },
  { name: "model reference limit", retry: [], accepted: false },
])(
  "legacy generation handles $name without an unintended submission",
  async ({ name, retry, accepted }) => {
    const { id: userId } = await createTestUser({ credits: 1000 });
    const { id: projectId } = await createTestProject(userId);
    const userMessage = "Recolor @subject using @style as a color reference.";
    const { runId } = await startAgentRun({
      projectId,
      userId,
      model: "fixture",
      selectedSkillId: null,
      userMessage: { text: userMessage, content: [{ type: "text", content: userMessage }] },
    });
    const scope = { projectId, userId, runId };
    const canvasContext = {
      shapes: [],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 480, h: 320 },
    };
    const firstInput =
      name === "model reference limit"
        ? { modelId: "seedance-2.5", referenceIds: ["style"] }
        : { referenceIds: ["missing-subject", "style"] };
    const call = (
      toolCallId: string,
      input: object,
      name = "generate_image",
    ): AgentModelToolCall => ({
      toolCallId,
      name,
      input: { prompt: "A colorful printed postcard", ...input },
    });
    const first = [
      call(
        "first",
        firstInput,
        name === "model reference limit" ? "generate_video" : "generate_image",
      ),
    ];
    const second = [call("correction", { referenceIds: retry })];
    if (!accepted) second.push(call("later", {}));
    let step = 0;
    const adapter: AgentModelAdapter = {
      identity: { provider: "fixture", protocol: "fixture", model: "fixture" },
      createSession: () => ({
        streamTurn: () => {
          const calls = [first, second][step++];
          if (!calls) throw new Error("Unexpected model step");
          return {
            async *[Symbol.asyncIterator]() {
              yield {
                type: "text_delta" as const,
                text: "<message>Checking the postcard.</message>",
              };
            },
            final: async () => {
              if (step === 1 && name === "user steering to independent generation") {
                const message =
                  "Instead generate a new independent postcard without any reference images.";
                const content = [{ type: "text" as const, content: message }];
                await acceptAgentSteering({
                  ...scope,
                  clientSubmissionId: randomUUID(),
                  content,
                  persistedContent: content,
                  message,
                  referenceImages: [],
                  canvasContext,
                });
              }
              return {
                finishReason: "tool_calls",
                toolCalls: calls,
                requestHash: "fixture",
                usage: null,
                timing: { firstChunkMs: 1, totalMs: 2 },
              };
            },
          };
        },
      }),
    };
    const referenceCatalog = ["style", "style-alias", "subject", "another"].map((id) => ({
      id,
      label: id,
      source: "attached" as const,
      currentTurn: true,
      url:
        id === "style-alias"
          ? "https://media.berryon.ai/fixtures/%73tyle.png"
          : `https://img.berryon.ai/fixtures/${id}.png`,
    }));
    await db.insert(aiImages).values(
      ["style", "subject", "another"].map((id) => ({
        projectId,
        userId,
        r2Key: `fixtures/${id}.png`,
        r2Url: `https://img.berryon.ai/fixtures/${id}.png`,
        width: 64,
        height: 64,
        fileSize: 100,
        status: "completed",
      })),
    );
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => {});
    await runAgentRuntime({
      ...scope,
      userMessage,
      adapter,
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      aiService: createMockServices().aiService,
      referenceCatalog,
      canvasContext,
      steering: createAgentSteeringController(scope),
      request: {
        system: [],
        initialMessages: [{ role: "user", content: userMessage }],
        maxOutputTokens: 1024,
        disableParallelToolCalls: false,
        tools: (await buildAgentTools()).filter((tool) =>
          ["generate_image", "generate_video"].includes(tool.name),
        ),
      },
    });
    expect(step).toBe(2);
    expect(submit).toHaveBeenCalledTimes(accepted ? 1 : 0);
    const [run] = await db.select().from(agentRuns).where(eq(agentRuns.id, runId));
    expect(run.status).toBe(accepted ? "completed" : "failed");
    const events = await db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId))
      .orderBy(asc(agentEvents.sequence));
    expect(
      events.filter((event) => event.type === "tool_call").map((event) => event.payload),
    ).toMatchObject([{ toolCallId: "first" }, { toolCallId: "correction" }]);
    const errorCode =
      name === "model reference limit"
        ? "MODEL_REFERENCE_LIMIT_EXCEEDED"
        : "MODEL_REFERENCE_NOT_FOUND";
    expect(events.find((event) => event.type === "tool_status")?.payload).toMatchObject({
      errorCode,
    });
    if (accepted) {
      expect(submit.mock.calls[0]?.[0]).toMatchObject({
        request: {
          referenceImages: retry.length
            ? retry.map(
                (id) =>
                  referenceCatalog.find((ref) => ref.id === (id === "style-alias" ? "style" : id))!
                    .url,
              )
            : undefined,
        },
      });
    } else {
      expect(
        events.some(
          (event) =>
            event.type === "text_segment" &&
            "role" in event.payload &&
            event.payload.role === "assistant",
        ),
      ).toBe(false);
      expect(writeSSE.mock.calls.some(([event]) => event.event === "message_delta")).toBe(false);
      expect(events.at(-1)).toMatchObject({
        type: "error",
        payload: { code: errorCode, retryable: false },
      });
      expect(writeSSE.mock.calls.at(-1)?.[0]).toMatchObject({
        event: "error",
        data: expect.stringContaining(errorCode),
      });
    }
  },
);
