/**
 * Bug class: an Agent step that only replies in text (an offer, a question or a refusal)
 * is forced to retry by an output processor, and the run fails once corrections run out.
 * Guards the 2026-12 production failures where "Tell me X and I'll generate it" ended in
 * AGENT_PROTOCOL_VIOLATION.
 *
 * Properties: with no tool calls, a promise never triggers a correction and the image-count
 * check never intervenes; a completion claim with no matching receipt is still corrected;
 * after spent corrections, text is delivered only when no correction disputed what it says.
 */
import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { imageOutputCountProcessor } from "./deliverables/image-output-count";
import { type ReviewOutput, reviewStep } from "./output-review";
import { acceptOutput } from "./output-review.test-helpers";
import { formatHistoryMessageContent } from "./prompt-messages";
import { canDeliverTextAfterExhaustedCorrections } from "./protocol-guard";

vi.mock("../../db", () => ({ db: {} }));

it("rejects an unsupported slide before dispatching any part of the batch", async () => {
  const validRatios = fc.array(fc.constantFrom("3:4", "16:9", "1:1"), { maxLength: 4 });
  await fc.assert(
    fc.asyncProperty(validRatios, validRatios, async (before, after) => {
      const supported = [...before, "3:4", ...after];
      const abort = vi.fn();
      const readCounts = vi.fn(async () => supported.map(() => 1));
      const processor = imageOutputCountProcessor({
        context: { generationOverrides: { imageModelIds: ["seedream-5-lite"] } },
        currentMessage: () => "Create a set of slides",
        enabled: () => true,
        readCounts,
      });
      const run = (ratios: string[]) =>
        processor.processOutputStep?.({
          toolCalls: ratios.map((aspectRatio) => ({
            toolName: "generate_image",
            args: { aspectRatio },
          })),
          abort,
          retryCount: 0,
          messageList: {},
        } as never);
      await run([...before, "4:5", ...after]);
      expect(abort).toHaveBeenCalledWith(expect.stringContaining("cannot produce 4:5"), {
        retry: true,
      });
      expect(readCounts).not.toHaveBeenCalled();
      await run(supported);
      expect(abort).toHaveBeenCalledTimes(1);
      expect(readCounts).toHaveBeenCalledOnce();
    }),
  );
});

it("explains repeated local failures once without replaying arbitrary error text", () => {
  const action = {
    type: "action" as const,
    action: {
      type: "generate_image",
      label: "Image",
      status: "error" as const,
      errorCode: "MODEL_IMAGE_RATIO_UNSUPPORTED",
      error: "private diagnostic",
    },
  };
  const content = formatHistoryMessageContent("assistant", [action, action]);
  expect(content.match(/unsupported aspect ratio/g)).toHaveLength(1);
  expect(content).not.toContain("private diagnostic");
  expect(formatHistoryMessageContent("user", [action])).toBe("");
});

const reply = fc.string({ minLength: 1, maxLength: 120 }).filter((text) => text.trim() !== "");
const action = fc.constantFrom("generate_image", "generate_video", "move_shape", "update_script");
const evidenceId = fc.option(fc.constantFrom("task:a", "tool:b", "c"), { nil: null });
const evidence = fc.array(
  fc.record({
    id: fc.constantFrom("task:a", "tool:b"),
    action,
    source: fc.constantFrom("task" as const, "tool" as const),
    status: fc.constantFrom("queued", "succeeded", "success", "error"),
  }),
  { minLength: 1, maxLength: 3 },
);
const base = { userMessage: "Make a poster.", constraints: [], ledgerAvailable: false, calls: [] };

function claiming(claims: Awaited<ReturnType<ReviewOutput>>["claims"]): ReviewOutput {
  return async (input) => ({ ...(await acceptOutput(input)), claims });
}

describe("text-only steps", () => {
  it("never corrects a text-only step that makes no action claim", async () => {
    await fc.assert(
      fc.asyncProperty(reply, evidence, async (text, records) => {
        expect(
          await reviewStep({ ...base, reply: text, evidence: records }, claiming([])),
        ).toBeNull();
      }),
    );
  });

  it("still corrects an unconditional promise the step did not act on", async () => {
    await fc.assert(
      fc.asyncProperty(
        reply,
        evidence,
        fc.array(fc.record({ kind: fc.constant("promise" as const), action, evidenceId }), {
          minLength: 1,
          maxLength: 3,
        }),
        async (text, records, claims) => {
          expect(
            await reviewStep({ ...base, reply: text, evidence: records }, claiming(claims)),
          ).toBe("ACTION_CLAIM_WITHOUT_TOOL");
        },
      ),
    );
  });

  it("still corrects a completion claim that no successful receipt supports", async () => {
    await fc.assert(
      fc.asyncProperty(reply, evidence, action, async (text, records, claimed) => {
        expect(
          await reviewStep(
            { ...base, reply: text, evidence: records },
            claiming([{ kind: "completion", action: claimed, evidenceId: "missing" }]),
          ),
        ).toBe("COMPLETION_CLAIM_WITHOUT_TOOL");
      }),
    );
  });

  it("never runs the image-count check on a step without tool calls", async () => {
    await fc.assert(
      fc.asyncProperty(
        reply,
        fc.array(fc.integer({ min: 1, max: 4 }), { minLength: 1, maxLength: 4 }),
        fc.constantFrom("stop", "tool-calls", "length", "other"),
        async (text, expected, finishReason) => {
          const abort = vi.fn();
          const readCounts = vi.fn(async () => expected);
          await imageOutputCountProcessor({
            context: {},
            currentMessage: () => "Make posters.",
            enabled: () => true,
            readCounts,
          }).processOutputStep?.({
            text,
            toolCalls: [],
            finishReason,
            state: {},
            abort,
            retryCount: 0,
            messageList: {},
          } as never);
          expect(abort).not.toHaveBeenCalled();
          expect(readCounts).not.toHaveBeenCalled();
        },
      ),
    );
  });

  it("delivers text after spent corrections only when none disputed what it says", () => {
    const safe = fc.constantFrom(
      "TOOL_USE_STOP_BUT_NO_TOOLS",
      "ACTION_CLAIM_WITHOUT_TOOL",
      "IMAGE_OUTPUT_COUNT_MISMATCH",
      "RESPONSE_LANGUAGE_MISMATCH",
    );
    const disputed = fc.constantFrom(
      "COMPLETION_CLAIM_WITHOUT_TOOL",
      "UNVERIFIED_TASK_STATE",
      "SUCCESSFUL_ACTION_DENIED",
      "SERVER_TASK_MARKER_WITHOUT_TOOL",
      "OUTPUT_REVIEW_UNAVAILABLE",
      "UNGROUNDED_DELIVERABLE_CLAIM",
      "REQUIRED_TOOL_MISSING",
    );
    const text = fc
      .stringMatching(/^[A-Za-z ,.?']{1,80}$/)
      .filter((value) => value.trim() !== "")
      .map((value) => `<message>${value}</message>`);
    fc.assert(
      fc.property(
        text,
        fc.array(safe, { minLength: 1, maxLength: 3 }),
        fc.array(disputed, { maxLength: 2 }),
        fc.nat({ max: 2 }),
        (value, safeCodes, disputedCodes, toolCallCount) => {
          expect(
            canDeliverTextAfterExhaustedCorrections({
              text: value,
              toolCallCount,
              corrections: [...safeCodes, ...disputedCodes],
            }),
          ).toBe(disputedCodes.length === 0 && toolCallCount === 0);
        },
      ),
    );
  });
});
