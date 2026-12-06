import { describe, expect, it } from "vitest";
import {
  buildTurnResult,
  type IterationSnapshot,
  recordNativeSkillResults,
  recordStreamStepChunk,
  resolveStepFirstChunkMs,
  type ToolRecord,
  toMastraMessages,
} from "./mastra-runtime-result";
import { ProcessorRetryTracker } from "./processor-retry-tracker";
import { buildTurnAnomalies } from "./turn-anomalies";

describe("Mastra runtime result", () => {
  it("retains native Skill results and errors by call ID without duplicating business records", () => {
    const records: ToolRecord[] = [];
    const iteration = {
      iteration: 1,
      text: "",
      isFinal: false,
      finishReason: "tool-calls",
      runId: "run",
      agentId: "agent",
      agentName: "Agent",
      messages: [],
      toolCalls: [
        { id: "load", name: "skill", args: { name: "photo-to-crayon" } },
        {
          id: "read",
          name: "skill_read",
          args: { skillName: "photo-to-crayon", path: "missing.md" },
        },
      ],
      toolResults: [
        { id: "load", name: "skill", result: "full instructions" },
        { id: "read", name: "skill_read", result: null, error: new Error("Missing file") },
      ],
    };
    recordNativeSkillResults(iteration, records);
    recordNativeSkillResults(iteration, records);
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      tool: { toolUseId: "load" },
      resultText: "full instructions",
      status: { status: "success", costsCredits: false },
    });
    expect(records[1]).toMatchObject({
      tool: { toolUseId: "read" },
      status: { status: "error", error: "Missing file" },
    });
  });

  it("preserves visual inputs for either model provider", () => {
    expect(
      toMastraMessages([
        {
          role: "user",
          content: [
            { type: "text", text: "Inspect this reference." },
            { type: "image", url: "https://example.com/reference.png" },
          ],
        },
      ]),
    ).toEqual([
      {
        role: "user",
        content: [
          { type: "text", text: "Inspect this reference." },
          { type: "image", image: new URL("https://example.com/reference.png") },
        ],
      },
    ]);
  });

  it("does not misclassify a processor retry as a provider empty response", () => {
    expect(
      buildTurnAnomalies({
        rawText: "",
        stopReason: "other",
        hasMessageTag: false,
        messageEnvelopeRequired: false,
        toolUseBlocks: [],
        ttfcMs: null,
        processorRetry: true,
      }),
    ).toEqual(["PROCESSOR_RETRY"]);
  });

  it.each([
    ["retry", "Ready to download.", []],
    ["tripwire", "文件已经就绪。", []],
    ["stop", "[Deliverable inventory]", []],
    ["stop", "Try a warmer palette.", ["Try a warmer palette."]],
  ] as const)(
    "keeps only accepted narration in replay events (%s, %s)",
    async (finishReason, text, visible) => {
      const result = await buildTurnResult({
        identity: { provider: "test", protocol: "test", model: "fixture" },
        request: {
          system: [],
          initialMessages: [],
          tools: [],
          deliverableLedger: [],
          maxOutputTokens: 100,
          disableParallelToolCalls: false,
        },
        iteration: {
          iteration: 1,
          text,
          finishReason,
          isFinal: true,
          durationMs: 1,
          runId: "r",
          agentId: "a",
          agentName: "a",
          messages: [],
          toolCalls: [],
          toolResults: [],
        },
        step: undefined,
        toolRecords: [],
        firstChunkMs: 0,
      });
      expect(result.rawText).toBe(text);
      expect(result.messageTexts).toEqual(visible);
    },
  );

  it("computes bounded modelMs, toolMs, and clearanceWaitMs in completion.timing", async () => {
    const iteration: IterationSnapshot = {
      iteration: 1,
      text: "<message>Done.</message>",
      isFinal: true,
      finishReason: "tool-calls",
      runId: "run-1",
      agentId: "agent",
      agentName: "Agent",
      messages: [],
      startedAt: 100,
      durationMs: 250,
      toolCalls: [
        { id: "c1", name: "generate_image", args: { prompt: "One" } },
        { id: "c2", name: "create_script", args: { title: "Two", content: "Body" } },
      ],
      toolResults: [],
    };
    const records: ToolRecord[] = [
      {
        tool: { toolUseId: "c1", name: "generate_image", input: { prompt: "One" } },
        status: {
          toolCallId: "c1",
          toolName: "generate_image",
          status: "pending",
          durationMs: 110,
        },
        resultText: "queued",
        clearanceWaitMs: 35,
      },
      {
        tool: { toolUseId: "c2", name: "create_script", input: { title: "Two", content: "Body" } },
        status: {
          toolCallId: "c2",
          toolName: "create_script",
          status: "dispatched",
          durationMs: 40,
        },
        resultText: "dispatched",
      },
    ];
    const result = await buildTurnResult({
      identity: { provider: "test", protocol: "test", model: "test-model" },
      request: {
        system: [],
        initialMessages: [],
        tools: [],
        maxOutputTokens: 100,
        disableParallelToolCalls: false,
      },
      iteration,
      step: undefined,
      toolRecords: records,
      firstChunkMs: 20,
      processorCorrections: [],
    });
    expect(result.completion.timing).toEqual({
      firstChunkMs: 20,
      totalMs: 250,
      toolMs: 150,
      modelMs: 100,
      clearanceWaitMs: 35,
    });
  });

  it("tracks per-step processor corrections and stream first-chunk timings across steps", () => {
    let stepIndex = 0;
    const tracker = new ProcessorRetryTracker(() => stepIndex);
    tracker.record("question", "ASK_USER_BATCH_INVALID");
    stepIndex = 1;
    tracker.record("image_output_count", "IMAGE_OUTPUT_COUNT_MISMATCH");
    stepIndex = 2;
    tracker.record("protocol", "REQUIRED_TOOL_MISSING");

    expect(tracker.totalCount).toBe(3);
    expect(tracker.codesForStep(0)).toEqual(["ASK_USER_BATCH_INVALID"]);
    expect(tracker.codesForStep(1)).toEqual(["IMAGE_OUTPUT_COUNT_MISMATCH"]);
    expect(tracker.codesForStep(2)).toEqual(["REQUIRED_TOOL_MISSING"]);
    expect(tracker.allCodes()).toEqual([
      "ASK_USER_BATCH_INVALID",
      "IMAGE_OUTPUT_COUNT_MISMATCH",
      "REQUIRED_TOOL_MISSING",
    ]);
    expect(tracker.lastCode()).toBe("REQUIRED_TOOL_MISSING");

    const stepFirstChunks: Array<number | null> = [];
    let streamStep = 0;
    streamStep = recordStreamStepChunk("start", streamStep, stepFirstChunks, 100);
    streamStep = recordStreamStepChunk("step-start", streamStep, stepFirstChunks, 130);
    streamStep = recordStreamStepChunk("text-start", streamStep, stepFirstChunks, 135);
    streamStep = recordStreamStepChunk("text-delta", streamStep, stepFirstChunks, 145);
    streamStep = recordStreamStepChunk("step-finish", streamStep, stepFirstChunks, 200);
    streamStep = recordStreamStepChunk("step-start", streamStep, stepFirstChunks, 240);
    streamStep = recordStreamStepChunk("tool-call", streamStep, stepFirstChunks, 265);
    streamStep = recordStreamStepChunk("step-finish", streamStep, stepFirstChunks, 300);
    streamStep = recordStreamStepChunk("step-start", streamStep, stepFirstChunks, 310);
    streamStep = recordStreamStepChunk("step-finish", streamStep, stepFirstChunks, 350);

    const baseSnapshot = {
      iteration: 1,
      text: "",
      toolCalls: [],
      toolResults: [],
      isFinal: false,
      finishReason: "retry",
      runId: "r",
      agentId: "a",
      agentName: "A",
      messages: [],
    };
    expect(
      resolveStepFirstChunkMs({
        index: 0,
        snapshot: { ...baseSnapshot, startedAt: 100, durationMs: 100 },
        stepFirstChunks,
        firstChunkAt: 100,
        sessionStart: 90,
      }),
    ).toBe(45);
    expect(
      resolveStepFirstChunkMs({
        index: 1,
        snapshot: { ...baseSnapshot, iteration: 2, startedAt: 200, durationMs: 100 },
        stepFirstChunks,
        firstChunkAt: 100,
        sessionStart: 90,
      }),
    ).toBe(65);
    expect(
      resolveStepFirstChunkMs({
        index: 2,
        snapshot: { ...baseSnapshot, iteration: 3, startedAt: 300, durationMs: 50 },
        stepFirstChunks,
        firstChunkAt: 100,
        sessionStart: 90,
      }),
    ).toBeNull();

    const emptyRetryFirstChunks: Array<number | null> = [];
    let retryStreamStep = 0;
    retryStreamStep = recordStreamStepChunk("start", retryStreamStep, emptyRetryFirstChunks, 100);
    retryStreamStep = recordStreamStepChunk(
      "step-start",
      retryStreamStep,
      emptyRetryFirstChunks,
      110,
    );
    retryStreamStep = recordStreamStepChunk(
      "response-metadata",
      retryStreamStep,
      emptyRetryFirstChunks,
      120,
    );
    retryStreamStep = recordStreamStepChunk(
      "tripwire",
      retryStreamStep,
      emptyRetryFirstChunks,
      130,
    );
    retryStreamStep = recordStreamStepChunk(
      "step-finish",
      retryStreamStep,
      emptyRetryFirstChunks,
      150,
    );
    retryStreamStep = recordStreamStepChunk(
      "step-start",
      retryStreamStep,
      emptyRetryFirstChunks,
      200,
    );
    retryStreamStep = recordStreamStepChunk(
      "text-start",
      retryStreamStep,
      emptyRetryFirstChunks,
      210,
    );
    retryStreamStep = recordStreamStepChunk(
      "text-delta",
      retryStreamStep,
      emptyRetryFirstChunks,
      245,
    );
    retryStreamStep = recordStreamStepChunk(
      "step-finish",
      retryStreamStep,
      emptyRetryFirstChunks,
      300,
    );
    retryStreamStep = recordStreamStepChunk(
      "step-start",
      retryStreamStep,
      emptyRetryFirstChunks,
      310,
    );
    retryStreamStep = recordStreamStepChunk(
      "tool-call",
      retryStreamStep,
      emptyRetryFirstChunks,
      365,
    );
    retryStreamStep = recordStreamStepChunk(
      "step-finish",
      retryStreamStep,
      emptyRetryFirstChunks,
      400,
    );

    expect(emptyRetryFirstChunks).toEqual([null, 245, 365]);
    expect(
      resolveStepFirstChunkMs({
        index: 0,
        snapshot: { ...baseSnapshot, iteration: 1, startedAt: 100, durationMs: 50 },
        stepFirstChunks: emptyRetryFirstChunks,
        firstChunkAt: 245,
        sessionStart: 90,
      }),
    ).toBeNull();
    expect(
      resolveStepFirstChunkMs({
        index: 1,
        snapshot: { ...baseSnapshot, iteration: 2, startedAt: 200, durationMs: 100 },
        stepFirstChunks: emptyRetryFirstChunks,
        firstChunkAt: 245,
        sessionStart: 90,
      }),
    ).toBe(45);
    expect(
      resolveStepFirstChunkMs({
        index: 2,
        snapshot: { ...baseSnapshot, iteration: 3, startedAt: 300, durationMs: 100 },
        stepFirstChunks: emptyRetryFirstChunks,
        firstChunkAt: 245,
        sessionStart: 90,
      }),
    ).toBe(65);
  });
});
