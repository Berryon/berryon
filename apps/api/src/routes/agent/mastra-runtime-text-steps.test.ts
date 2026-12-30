import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentMessages, agentRuns, agentSteps, balanceLedger } from "../../db/schema";
import { settleAgentRunCharge } from "../../lib/agent-run-billing";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { startAgentRun } from "./agent-run-persistence";
import type { MastraAgentLanguageModel } from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import type { ReviewOutput } from "./output-review";
import { acceptOutput } from "./output-review.test-helpers";
import { classifyStep } from "./output-review.test-support";

const USER_ID = "agent-v2-text-step-user";
const USER_MESSAGE = "Make me a launch poster.";
const OFFER = "Tell me the poster size and I'll generate it.";
const FALSE_CLAIM = "I generated the poster for you.";

// Production replies are reviewed once the project has task evidence.
const reviewedContext = { taskSummaries: [{ id: "task-1", type: "image", status: "succeeded" }] };

const LONG_REPLY = `${"Keep one soft window light on the bottle and leave the wall matte. ".repeat(4).trim()}

- **Palette**: warm bone and iron oxide
- **Type**: narrow serif, two lines`;

type Attempt = { text: string; finishReason?: "stop" | "tool-calls"; toolName?: string };

const previousSelfHostMode = process.env.SELF_HOST_MODE;
afterEach(() => {
  if (previousSelfHostMode === undefined) delete process.env.SELF_HOST_MODE;
  else process.env.SELF_HOST_MODE = previousSelfHostMode;
});

describe("Mastra text-only steps", () => {
  let projectId = "";

  beforeEach(async () => {
    process.env.SELF_HOST_MODE = "false";
    const user = await createTestUser({ id: USER_ID, balanceMicroUsd: 10_000_000 });
    projectId = (await createTestProject(user.id)).id;
  });

  it("completes a conditional offer with no tool calls as text", async () => {
    // The verifier reads a conditional offer as no action claim.
    classifyStep.mockImplementation(withClaims());
    const result = await run([{ text: OFFER }]);

    expect(result.modelCalls).toBe(1);
    expect(result.status).toBe("completed");
    expect(result.streamedText).toBe(OFFER);
    expect(result.assistant).toEqual([{ type: "text", content: OFFER }]);
    expect(result.steps.map((step) => step.discarded)).toEqual([false]);
  });

  it("still corrects a false claim of a finished action, without streaming the rejected text", async () => {
    classifyStep.mockImplementation(async (input) =>
      input.reply.includes(FALSE_CLAIM)
        ? withClaims({ kind: "completion", action: "generate_image" })(input)
        : acceptOutput(input),
    );
    const result = await run([{ text: FALSE_CLAIM }, { text: OFFER }]);

    expect(result.modelCalls).toBe(2);
    expect(result.status).toBe("completed");
    expect(result.streamedText).toBe(OFFER);
    expect(result.persistedText).not.toContain(FALSE_CLAIM);
    expect(result.steps.map((step) => step.discarded)).toEqual([true, false]);
    expect(result.steps[0]?.processorCorrections).toEqual(["COMPLETION_CLAIM_WITHOUT_TOOL"]);
  });

  it("delivers the final text reply when corrections run out, and bills only that step", async () => {
    classifyStep.mockImplementation(acceptOutput);
    // Each attempt ends with a tool-call finish reason but no tool call.
    const result = await run(
      [0, 1, 2].map((attempt) => ({
        text: `Which poster size do you want? (${attempt})`,
        finishReason: "tool-calls" as const,
      })),
    );

    expect(result.modelCalls).toBe(3);
    expect(result.status).toBe("completed");
    expect(result.events).not.toContain("error");
    expect(result.streamedText).toBe("Which poster size do you want? (2)");
    expect(result.persistedText).not.toContain("(0)");
    expect(result.persistedText).not.toContain("(1)");
    expect(result.assistant).toEqual([
      { type: "text", content: "Which poster size do you want? (2)" },
    ]);
    expect(result.steps.map((step) => step.discarded)).toEqual([true, true, false]);

    const settlement = await settleAgentRunCharge(result.runId);
    const [entry] = await db
      .select({ metadata: balanceLedger.metadata })
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, USER_ID));
    const metadata = entry?.metadata as { steps: unknown[]; excludedSteps: unknown[] };
    expect(metadata.steps).toEqual([expect.objectContaining({ turnIndex: 2 })]);
    expect(metadata.excludedSteps).toEqual([
      expect.objectContaining({ turnIndex: 0 }),
      expect.objectContaining({ turnIndex: 1 }),
    ]);
    expect(settlement?.chargedMicroUsd).toBeGreaterThan(0);
  });

  it("fails without showing or billing text when every attempt falsely claims a finished action", async () => {
    classifyStep.mockImplementation(withClaims({ kind: "completion", action: "generate_image" }));
    const result = await run([0, 1, 2].map((attempt) => ({ text: `${FALSE_CLAIM} (${attempt})` })));

    expect(result.modelCalls).toBe(3);
    expect(result.status).toBe("failed");
    expect(result.events).toContain("error");
    expect(result.streamedText).toBe("");
    expect(result.persistedText).not.toContain(FALSE_CLAIM);
    expect(result.steps.map((step) => step.discarded)).toEqual([true, true, true]);
    expect(await settleAgentRunCharge(result.runId)).toEqual({
      chargedMicroUsd: 0,
      followUp: false,
    });
  });

  it("drafts a reply that needs no review, and leaves the final events and records unchanged", async () => {
    const drafted = await run([{ text: LONG_REPLY }], {});
    expect(drafted.events).toEqual([
      "run_started",
      "message_draft",
      "text_segment_start",
      "message_delta",
      "text_segment_end",
      "done",
    ]);
    expect(LONG_REPLY.startsWith(drafted.draft)).toBe(true);
    expect(drafted.draft).toContain("**Palette**");
    expect(drafted.streamedText).toBe(LONG_REPLY);
    expect(drafted.assistant).toEqual([{ type: "text", content: LONG_REPLY }]);
    expect(drafted.persistedText).not.toContain("message_draft");
    expect(classifyStep).not.toHaveBeenCalled();
  });

  it("sends no draft when the project has task records to check the reply against", async () => {
    const reviewed = await run([{ text: LONG_REPLY }]);
    expect(reviewed.events).toEqual([
      "run_started",
      "text_segment_start",
      "message_delta",
      "text_segment_end",
      "done",
    ]);
    expect(reviewed.streamedText).toBe(LONG_REPLY);
    expect(classifyStep).toHaveBeenCalledOnce();
  });

  it("withdraws the draft of a rejected step before the next step and drafts no more", async () => {
    const result = await run(
      [{ text: LONG_REPLY, finishReason: "tool-calls" }, { text: `Final. ${LONG_REPLY}` }],
      {},
    );
    expect(result.draftEvents).toEqual([{ text: expect.any(String) }, { reset: true }]);
    expect(result.streamedText).toBe(`Final. ${LONG_REPLY}`);
    expect(result.assistant).toEqual([{ type: "text", content: `Final. ${LONG_REPLY}` }]);
  });

  it("keeps drafted text before a tool call as its own part of the reply", async () => {
    const result = await run(
      [
        { text: LONG_REPLY, finishReason: "tool-calls", toolName: "read_canvas" },
        { text: "The canvas is empty." },
      ],
      {},
    );
    expect(result.draftEvents).toEqual([{ text: expect.any(String) }]);
    expect(result.events.filter((event) => event === "message_delta")).toHaveLength(2);
    expect(result.streamedText).toBe(`${LONG_REPLY}The canvas is empty.`);
    expect(result.assistant?.slice(0, 2)).toEqual([
      { type: "text", content: LONG_REPLY },
      { type: "text", content: "The canvas is empty." },
    ]);
  });

  async function run(
    attempts: Attempt[],
    context: Partial<typeof reviewedContext> = reviewedContext,
  ) {
    const { aiService } = createMockServices();
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: USER_ID,
      model: "deepseek-v4-flash-vision-exp",
      selectedSkillId: null,
      userMessage: { text: USER_MESSAGE, content: [{ type: "text", content: USER_MESSAGE }] },
    });
    let call = 0;
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => {
        const attempt = attempts[Math.min(call++, attempts.length - 1)]!;
        return { stream: textStream(`t${call}`, attempt) };
      },
    });
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => undefined);
    await runMastraAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      model: model as unknown as MastraAgentLanguageModel,
      identity: {
        provider: "deepseek",
        protocol: "openai-chat-completions",
        model: "deepseek-v4-flash-vision-exp",
      },
      request: {
        system: [{ text: "Help with design work." }],
        initialMessages: [{ role: "user", content: USER_MESSAGE }],
        tools: [],
        maxOutputTokens: 8192,
        disableParallelToolCalls: false,
      },
      runId,
      userMessageId,
      projectId,
      userId: USER_ID,
      userMessage: USER_MESSAGE,
      aiService,
      ...context,
    });
    const events = writeSSE.mock.calls.map(([event]) => event);
    const draftEvents = events
      .filter((event) => event.event === "message_draft")
      .map((event) => JSON.parse(event.data) as { reset?: boolean; text?: string });
    const [runRow] = await db
      .select({ status: agentRuns.status })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId));
    const [assistant] = await db
      .select({ content: agentMessages.content })
      .from(agentMessages)
      .where(eq(agentMessages.role, "assistant"));
    const stepRows = await db
      .select({ responseContent: agentSteps.responseContent })
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId))
      .orderBy(asc(agentSteps.turnIndex));
    const eventRows = await db
      .select({ type: agentEvents.type, payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId));
    return {
      runId,
      modelCalls: model.doStreamCalls.length,
      status: runRow?.status,
      events: events.map((event) => event.event),
      draftEvents,
      draft: draftEvents.map(({ text }) => text ?? "").join(""),
      streamedText: events
        .filter((event) => event.event === "message_delta")
        .map((event) => (JSON.parse(event.data) as { text: string }).text)
        .join(""),
      persistedText: JSON.stringify({
        assistant: assistant?.content,
        events: eventRows,
        messageTexts: stepRows.map(
          (row) => (row.responseContent as { messageTexts?: unknown }).messageTexts,
        ),
      }),
      assistant: assistant?.content,
      steps: stepRows.map(
        (row) => row.responseContent as { discarded?: boolean; processorCorrections?: string[] },
      ),
    };
  }
});

function withClaims(claim?: { kind: "promise" | "completion"; action: string }): ReviewOutput {
  return async (input) => ({
    ...(await acceptOutput(input)),
    claims: claim ? [{ ...claim, evidenceId: null }] : [],
  });
}

function textStream(id: string, attempt: Attempt): ReadableStream {
  const parts = [
    { type: "stream-start", warnings: [] },
    { type: "text-start", id },
    { type: "text-delta", id, delta: `<message>${attempt.text}</message>` },
    { type: "text-end", id },
    ...(attempt.toolName
      ? [{ type: "tool-call", toolCallId: `${id}-call`, toolName: attempt.toolName, input: "{}" }]
      : []),
    {
      type: "finish",
      finishReason: attempt.finishReason ?? "stop",
      usage: { inputTokens: 1_000, outputTokens: 50, totalTokens: 1_050 },
    },
  ];
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });
}
