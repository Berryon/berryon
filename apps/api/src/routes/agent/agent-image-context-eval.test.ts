/**
 * Bounded live-model sandbox through the complete production Mastra runtime.
 * Run ONLY with scripts/agent-image-context-eval.config.ts: the normal API config owns DB cleanup.
 * AGENT_IMAGE_CONTEXT_EVAL_LIVE=1 enables model billing, never media generation or DB writes.
 */
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { getDefaultGptImage2Dimensions, validateGptImage2Dimensions } from "@repo/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildImageContextFixture,
  imageContextScenarios,
  PRODUCT_IMAGE,
  ROOM_IMAGE,
  SOURCE_HEIGHT,
  SOURCE_WIDTH,
} from "../../../scripts/agent-image-context-eval-fixtures";
import { env } from "../../env";
import type { AgentModelIdentity } from "../../lib/agent-model/types";
import type { IAIService } from "../../services/types";
import { createMastraModel, type MastraAgentLanguageModel } from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import { buildAgentSessionRequest } from "./model-request";
import { buildAgentTools } from "./tools";

const evidence = vi.hoisted(() => ({
  attempts: [] as Array<Record<string, unknown>>,
  turns: [] as Array<Record<string, any>>,
  submissions: [] as Array<Record<string, any>>,
  finalizations: [] as Array<Record<string, any>>,
  sessions: [] as Array<Record<string, any>>,
  corrections: [] as string[][],
  dimensionReads: 0,
  forbiddenAccess: 0,
}));

vi.mock("../../db", () => ({
  db: new Proxy(
    {},
    {
      get() {
        evidence.forbiddenAccess++;
        throw new Error("EVAL_DATABASE_ACCESS_FORBIDDEN");
      },
    },
  ),
  getDb: () => {
    evidence.forbiddenAccess++;
    throw new Error("EVAL_DATABASE_ACCESS_FORBIDDEN");
  },
}));
vi.mock("../../lib/logger", () => {
  const logger = {
    child: () => logger,
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
  return { appLogger: logger };
});
vi.mock("./agent-runtime-persistence", () => ({
  persistAgentTurn: async (input: Record<string, any>) => {
    evidence.turns.push(input);
  },
  persistAgentTurnEvents: async () => undefined,
  persistCanvasDispatch: async () => undefined,
  writeAgentEvent: async () => undefined,
}));
vi.mock("./agent-run-persistence", () => ({
  finalizeAgentRun: async (input: Record<string, any>) => {
    evidence.finalizations.push(input);
    return { status: input.status };
  },
  failAgentRun: async (input: Record<string, any>) => {
    evidence.finalizations.push({ ...input, status: "failed" });
    return { status: "failed" as const };
  },
}));
vi.mock("./agent-logger", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./agent-logger")>()),
  writeSessionLog: (input: Record<string, any>) => {
    evidence.sessions.push(input);
  },
}));
vi.mock("./skill-history", () => ({
  recordAgentSkillUsage: async () => undefined,
}));
vi.mock("../../lib/generation-task-service", async () => ({
  GenerationTaskSubmissionError: (await import("../../lib/generation-task-service-helpers"))
    .GenerationTaskSubmissionError,
  submitGenerationTask: async (input: Record<string, any>) => {
    evidence.submissions.push(input);
    return { id: `eval-task-${evidence.submissions.length}`, status: "queued" };
  },
}));
vi.mock("../../lib/media-resource-access", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: async () => undefined,
  readVerifiedImageDimensions: async (url: string) => {
    evidence.dimensionReads++;
    return url === ROOM_IMAGE
      ? { width: SOURCE_WIDTH, height: SOURCE_HEIGHT }
      : { width: 1024, height: 1024 };
  },
}));
// Transparent recording wrappers: validation, guards, handler bodies, and processor stay real.
vi.mock("./emit-action", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./emit-action")>();
  return {
    ...actual,
    prepareToolAction: async (...args: Parameters<typeof actual.prepareToolAction>) => {
      const result = await actual.prepareToolAction(...args);
      evidence.attempts.push({
        name: args[0].name,
        input: args[0].input,
        toolCallId: args[0].toolUseId,
        prepared: result.success,
        ...(!result.success ? { status: result.status } : {}),
      });
      return result;
    },
    emitPreparedToolAction: async (...args: Parameters<typeof actual.emitPreparedToolAction>) => {
      const result = await actual.emitPreparedToolAction(...args);
      const attempt = evidence.attempts.find((item) => item.toolCallId === args[0].tool.toolUseId);
      if (attempt) attempt.status = result;
      return result;
    },
  };
});
vi.mock("./protocol-guard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./protocol-guard")>();
  return {
    ...actual,
    buildMastraProtocolProcessor: (
      ...args: Parameters<typeof actual.buildMastraProtocolProcessor>
    ) => {
      evidence.corrections.push(args[0].violations);
      return actual.buildMastraProtocolProcessor(...args);
    },
  };
});

beforeEach(() => {
  evidence.attempts.length = 0;
  evidence.turns.length = 0;
  evidence.submissions.length = 0;
  evidence.finalizations.length = 0;
  evidence.sessions.length = 0;
  evidence.corrections.length = 0;
  evidence.dimensionReads = 0;
  evidence.forbiddenAccess = 0;
});

const aiService = new Proxy({} as IAIService, {
  get() {
    evidence.forbiddenAccess++;
    throw new Error("EVAL_MEDIA_PROVIDER_ACCESS_FORBIDDEN");
  },
});

async function executeScenario(
  scenario: (typeof imageContextScenarios)[number],
  model: MastraAgentLanguageModel,
  identity: AgentModelIdentity = {
    provider: "deepseek",
    protocol: "openai-responses",
    model: "eval-mock",
  },
  timeoutMs = 90_000,
) {
  const fixture = buildImageContextFixture(scenario);
  const { request, contextBudget } = buildAgentSessionRequest({
    ...fixture,
    currentMessage: scenario.message,
    tools: await buildAgentTools({ includeV2CanvasTools: true }),
    enableCanvasVision: true,
    modelPreferences: { imageModelIds: ["gpt-image-2.5-flare"] },
  });
  const visualBlocks = request.initialMessages.flatMap((message) =>
    typeof message.content === "string"
      ? []
      : message.content.filter((block) => block.type === "image"),
  ).length;
  expect(visualBlocks).toBeGreaterThan(0);
  const events: Array<{ event: string; data: Record<string, any> }> = [];
  await runMastraAgentRuntime({
    stream: {
      aborted: false,
      onAbort: () => undefined,
      writeSSE: async (event) => {
        events.push({ event: event.event, data: JSON.parse(event.data) });
      },
    },
    model,
    identity,
    request,
    contextBudget,
    runId: randomUUID(),
    projectId: "eval-image-context",
    userId: "eval-no-account",
    userMessage: scenario.message,
    trustedUserText: scenario.message,
    aiService,
    generationOverrides: { imageModelIds: ["gpt-image-2.5-flare"] },
    referenceCatalog: fixture.referenceCatalog,
    canvasContext: fixture.canvasContext,
    canvasShapeIds: fixture.canvasContext.shapes.map((shape) => shape.id),
    timeoutMs,
  });
  return { events, visualBlocks, fixture };
}

describe("image context eval boundary (no model billing)", () => {
  it("runs real tool validation, image parameters, and runtime termination without persistence", async () => {
    const model = new MastraLanguageModelV2Mock({
      doStream: {
        stream: streamParts([
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "text" },
          { type: "text-delta", id: "text", delta: "我会保留房间构图，只调整落地灯颜色。" },
          { type: "text-end", id: "text" },
          { type: "tool-input-start", id: "call-image", toolName: "generate_image" },
          {
            type: "tool-input-delta",
            id: "call-image",
            delta: JSON.stringify({
              prompt: "Preserve the room photo; change only the floor lamp to red.",
              referenceIds: ["eval:room"],
              preserveReferenceId: "eval:room",
              numberOfImages: 1,
            }),
          },
          { type: "tool-input-end", id: "call-image" },
          {
            type: "finish",
            finishReason: "tool-calls",
            usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
          },
        ]),
      },
    });
    await executeScenario(imageContextScenarios[0], model as unknown as MastraAgentLanguageModel);
    expect(evidence.submissions).toHaveLength(1);
    expect(evidence.finalizations.at(-1)?.status).toBe("completed");
    expect(evidence.forbiddenAccess).toBe(0);
    expect(evidence.turns[0].turnResult.completion.usage.inputTokens).toBe(10);
    expect(evidence.submissions[0].request).toMatchObject({ width: 1152, height: 864 });
    expect(evidence.dimensionReads).toBe(1);
    expect(evidence.attempts.map((attempt) => attempt.name)).toEqual(["generate_image"]);
  });

  it("reports exhausted processor corrections as failure with no generated task", async () => {
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => ({
        stream: streamParts([
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "invalid" },
          {
            type: "text-delta",
            id: "invalid",
            delta: '<function_calls><invoke name="inspect_image" /></function_calls>',
          },
          { type: "text-end", id: "invalid" },
          {
            type: "finish",
            finishReason: "stop",
            usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
          },
        ]),
      }),
    });
    const result = await executeScenario(
      imageContextScenarios[0],
      model as unknown as MastraAgentLanguageModel,
    );
    expect(evidence.finalizations.at(-1)).toMatchObject({
      status: "failed",
      code: "AGENT_PROTOCOL_VIOLATION",
    });
    expect(result.events).toContainEqual(
      expect.objectContaining({
        event: "error",
        data: expect.objectContaining({ code: "AGENT_PROTOCOL_VIOLATION" }),
      }),
    );
    expect(evidence.submissions).toHaveLength(0);
  });

  it("reports runtime timeout as failure rather than user cancellation", async () => {
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return {
          stream: streamParts([
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "late" },
            { type: "text-delta", id: "late", delta: "<message>建议稍后再试。</message>" },
            { type: "text-end", id: "late" },
            {
              type: "finish",
              finishReason: "stop",
              usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
            },
          ]),
        };
      },
    });
    await executeScenario(
      imageContextScenarios[4],
      model as unknown as MastraAgentLanguageModel,
      undefined,
      1,
    );
    expect(evidence.finalizations.at(-1)).toMatchObject({
      status: "failed",
      code: "AGENT_RUNTIME_TIMEOUT",
    });
    expect(evidence.submissions).toHaveLength(0);
  });
});

const live = process.env.AGENT_IMAGE_CONTEXT_EVAL_LIVE === "1";
const filter = process.env.AGENT_EVAL_SCENARIO?.split(",");
const selected = imageContextScenarios.filter(
  (scenario) => !filter || filter.includes(scenario.name),
);
const repeats = Number(process.env.AGENT_EVAL_REPEATS ?? "1");
if (!Number.isInteger(repeats) || repeats < 1 || repeats > 3)
  throw new Error("AGENT_EVAL_REPEATS must be 1–3");
if (filter && selected.length !== new Set(filter).size)
  throw new Error("Unknown or duplicate AGENT_EVAL_SCENARIO");
const logPath =
  process.env.AGENT_EVAL_OUTPUT ??
  path.resolve("logs/agent/test", `image-context-${Date.now()}.jsonl`);

describe.skipIf(!live)("live DeepSeek image context full-runtime sandbox", () => {
  for (const scenario of selected) {
    for (let repeat = 1; repeat <= repeats; repeat++) {
      it(`${scenario.name} repeat ${repeat}`, async () => {
        const started = Date.now();
        const config = createMastraModel("deepseek-v4-flash-vision", env);
        const originalFetch = globalThis.fetch;
        const requests: Array<Record<string, unknown>> = [];
        const gitRevision = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
        const workingTreeDirty =
          execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim().length > 0;
        if (
          process.env.AGENT_EVAL_REVISION &&
          !gitRevision.startsWith(process.env.AGENT_EVAL_REVISION)
        ) {
          throw new Error("AGENT_EVAL_REVISION does not match this checkout");
        }
        const allowedHost = new URL(env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com").host;
        let passed = false;
        let error: string | undefined;
        let result: Awaited<ReturnType<typeof executeScenario>> | undefined;
        globalThis.fetch = async (input, init) => {
          const url = new URL(
            typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
          );
          const rawBody = typeof init?.body === "string" ? JSON.parse(init.body) : {};
          if (rawBody.model) {
            if (url.host !== allowedHost || requests.length >= 6)
              throw new Error("EVAL_MODEL_REQUEST_BUDGET_OR_HOST");
            const request = {
              model: rawBody.model,
              requestHash: createHash("sha256").update(JSON.stringify(rawBody)).digest("hex"),
              imageBlocks: (
                JSON.stringify(rawBody.input ?? rawBody.messages ?? []).match(
                  /"(?:input_image|image_url)"/g,
                ) ?? []
              ).length,
              status: 0,
            };
            requests.push(request);
            const response = await originalFetch(input, init);
            request.status = response.status;
            return response;
          }
          if (![ROOM_IMAGE, PRODUCT_IMAGE].includes(url.href))
            throw new Error("EVAL_NETWORK_DESTINATION_FORBIDDEN");
          return originalFetch(input, init);
        };
        try {
          result = await executeScenario(scenario, config.model, config.identity);
          expect(evidence.forbiddenAccess).toBe(0);
          expect(evidence.finalizations.at(-1)?.status).toBe("completed");
          expect(evidence.submissions.length).toBeLessThanOrEqual(1);
          expect(evidence.attempts.length).toBeLessThanOrEqual(8);
          expect(evidence.corrections.flat().length).toBeLessThanOrEqual(2);
          const signatures = evidence.attempts.map((attempt) =>
            JSON.stringify([attempt.name, attempt.input]),
          );
          expect(
            signatures.every(
              (signature) => signatures.filter((item) => item === signature).length <= 2,
            ),
          ).toBe(true);
          expect(requests.length).toBeGreaterThan(0);
          expect(requests.every((request) => request.status === 200)).toBe(true);
          expect(requests[0].imageBlocks).toBeGreaterThan(0);
          if (scenario.forbiddenGeneration) expect(evidence.submissions).toHaveLength(0);
          if (scenario.forbiddenMutations)
            expect(
              evidence.attempts.every((attempt) =>
                ["read_canvas", "inspect_image"].includes(String(attempt.name)),
              ),
            ).toBe(true);
          if (scenario.name === "layout-only")
            expect(
              result.events.some(
                (event) =>
                  event.event === "action" &&
                  ["move_shape", "arrange_shapes"].includes(event.data._type),
              ),
            ).toBe(true);
          if (scenario.expectedSource) {
            expect(evidence.submissions).toHaveLength(1);
            const submitted = evidence.submissions[0].request;
            expect(submitted.referenceImages[0]).toBe(ROOM_IMAGE);
            if (scenario.name === "old-source-current-style") {
              expect(submitted.referenceImages).toContain(PRODUCT_IMAGE);
            }
            const dimensions =
              submitted.width && submitted.height
                ? { width: submitted.width, height: submitted.height }
                : getDefaultGptImage2Dimensions(submitted.aspectRatio);
            expect(dimensions, "Submission needs known legal dimensions").toBeTruthy();
            expect(validateGptImage2Dimensions(dimensions!.width, dimensions!.height)).toBeNull();
            expect(
              Math.abs(dimensions!.width / dimensions!.height / scenario.expectedRatio! - 1),
            ).toBeLessThan(0.015);
          }
          passed = true;
        } catch (cause) {
          error =
            cause instanceof Error ? cause.message.slice(0, 500) : "Unknown evaluation failure";
          throw cause;
        } finally {
          globalThis.fetch = originalFetch;
          mkdirSync(path.dirname(logPath), { recursive: true });
          const record = {
            scenario: scenario.name,
            repeat,
            label: process.env.AGENT_EVAL_LABEL ?? "unlabelled",
            gitRevision,
            workingTreeDirty,
            passed,
            error,
            elapsedMs: Date.now() - started,
            identity: config.identity,
            requests,
            fixture: {
              controlledSourceWidth: SOURCE_WIDTH,
              controlledSourceHeight: SOURCE_HEIGHT,
              displayWidth: 1024,
              displayHeight: 768,
              geometryIsSynthetic: true,
            },
            visualBlocks: result?.visualBlocks,
            terminalStatus: evidence.finalizations.at(-1)?.status,
            attempts: evidence.attempts,
            processorCorrections: evidence.corrections.flat(),
            turns: evidence.turns.map(({ turnResult }) => ({
              tools: turnResult.completion.toolCalls,
              usage: turnResult.completion.usage,
              finishReason: turnResult.completion.finishReason,
              anomalies: turnResult.anomalies,
              processorCorrections: turnResult.processorCorrections,
              toolStatuses: turnResult.toolStatuses,
            })),
            submissions: evidence.submissions.map((submission) => submission.request),
            dimensionReads: evidence.dimensionReads,
            forbiddenAccess: evidence.forbiddenAccess,
          };
          appendFileSync(logPath, `${JSON.stringify(record)}\n`);
          console.log(
            JSON.stringify({
              scenario: scenario.name,
              repeat,
              passed,
              elapsedMs: record.elapsedMs,
              terminalStatus: record.terminalStatus,
              requests: requests.length,
              tools: evidence.attempts.map((attempt) => attempt.name),
              logPath,
            }),
          );
        }
      });
    }
  }
});

function streamParts(parts: unknown[]): ReadableStream {
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });
}
