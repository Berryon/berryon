import { describe, expect, it, vi } from "vitest";
import { type ReviewOutput, reviewStep } from "./output-review";
import { acceptOutput } from "./output-review.test-helpers";

describe("reviewed narration", () => {
  const input = {
    userMessage: "",
    calls: [],
    constraints: [],
    ledgerAvailable: false,
    evidence: [],
  };
  it.each([
    ["The render is yours.", "completion"],
    ["Your image is finished.", "completion"],
    ["成品可以取走了。", "completion"],
    ["I'll make one now.", "promise"],
    ["我这就动手。", "promise"],
    ["I never made that image.", "deniedCompletion"],
    ["我没有生成那张图。", "deniedCompletion"],
  ] as const)("checks the matching receipt for %s", async (reply, kind) => {
    const review: ReviewOutput = async (data) => ({
      ...(await acceptOutput(data)),
      claims: [{ kind, action: "image", evidenceId: "target" }],
    });
    for (const status of ["queued", "running", "dispatched", "error", "succeeded"]) {
      const evidence = [
        { id: "other", action: "read_canvas", source: "tool" as const, status: "success" },
        { id: "target", action: "image", source: "task" as const, status },
      ];
      const value = await reviewStep({ ...input, reply, evidence }, review);
      // A text-only step reports nothing as done, so a promise in it is not corrected.
      expect(value).toBe(
        kind === "promise"
          ? null
          : kind === "deniedCompletion"
            ? status === "succeeded"
              ? "SUCCESSFUL_ACTION_DENIED"
              : null
            : status === "succeeded"
              ? null
              : "COMPLETION_CLAIM_WITHOUT_TOOL",
      );
    }
  });
  it.each([
    "Once you choose, I can move it.",
    "确认后可以移过去。",
    "The image is queued.",
    "还没完成。",
  ])("accepts conditional offers and reported pending work: %s", async (reply) => {
    expect(await reviewStep({ ...input, reply }, acceptOutput)).toBeNull();
  });
  it.each(["The pack landed.", "文件都齐了。", "Each file is available."])(
    "routes outcome prose through server inventory: %s",
    async (reply) => {
      const review: ReviewOutput = async (data) => ({
        ...(await acceptOutput(data)),
        inventory: true,
      });
      expect(await reviewStep({ ...input, ledgerAvailable: true, reply }, review)).toBe(
        "UNGROUNDED_DELIVERABLE_CLAIM",
      );
    },
  );
  it("skips the fixed inventory marker and fails closed on incomplete review", async () => {
    const review = vi.fn().mockRejectedValue(new Error("timeout"));
    expect(
      await reviewStep(
        { ...input, reply: "[Deliverable inventory]", ledgerAvailable: true },
        review,
      ),
    ).toBeNull();
    expect(review).not.toHaveBeenCalled();
    expect(await reviewStep({ ...input, reply: "好的。" }, review)).toBeNull();
    expect(review).not.toHaveBeenCalled();
    expect(await reviewStep({ ...input, priorTools: "read", reply: "好的。" }, review)).toBeNull();
    expect(review).toHaveBeenCalledTimes(1);
    expect(await reviewStep({ ...input, priorTools: "state", reply: "好的。" }, review)).toBe(
      "OUTPUT_REVIEW_UNAVAILABLE",
    );
    expect(await reviewStep({ ...input, reply: "Ready.", ledgerAvailable: true }, review)).toBe(
      "UNGROUNDED_DELIVERABLE_CLAIM",
    );
  });
});
