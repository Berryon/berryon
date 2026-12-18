import { formatCostUsd, quoteNanoBanana3DecomposeMicroUsd } from "@repo/shared";
import { describe, expect, it, vi } from "vitest";
import {
  briaDecompositionInformation,
  briaDecompositionQuestion,
  briaQuestionAnswer,
  decompositionOutcome,
} from "./decompose-intent";

const baseCtx = {
  userMessage: "Split this image into layers",
  responseLanguage: { tag: "en", name: "English", source: "current" as const },
  currentEditRequest: undefined,
  confirmedDecompositionMode: undefined,
  confirmedBriaChoice: undefined,
};

describe("decompose-intent", () => {
  it("selects nano-banana-3 as the default standard layer decomposition model", () => {
    expect(decompositionOutcome(baseCtx, { mode: "layers" })).toBe("nano-banana-3");
    expect(decompositionOutcome({ ...baseCtx, confirmedDecompositionMode: "layers" }, {})).toBe(
      "nano-banana-3",
    );
    expect(decompositionOutcome(baseCtx, { mode: "editable_text" })).toBe("bria-ad-delayer");
  });

  it("keeps provider rerun consent and omits platform prices when self-hosted", () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    try {
      for (const ctx of [
        baseCtx,
        {
          ...baseCtx,
          responseLanguage: { tag: "zh", name: "Chinese", source: "current" as const },
          userMessage: "支持哪些拆层方式？",
        },
      ]) {
        const question = briaDecompositionQuestion(ctx);
        expect(question.prompt).not.toContain("$");
        expect(briaDecompositionInformation(ctx)).not.toContain("$");
        expect(briaQuestionAnswer(ctx, question, question.options[0])).toBe("apply");
        expect(briaQuestionAnswer(ctx, question, question.options[1])).toBe("keep");
        expect(
          briaQuestionAnswer(ctx, { ...question, prompt: "other" }, question.options[0]),
        ).toBeUndefined();
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("reports Nano Banana 3 pricing in briaDecompositionInformation", () => {
    const expectedLayerPrice = formatCostUsd(
      quoteNanoBanana3DecomposeMicroUsd({ layerCount: 1 }).microUsd,
    );
    const enInfo = briaDecompositionInformation(baseCtx);
    expect(enInfo).toContain("Nano Banana 3");
    expect(enInfo).toContain(expectedLayerPrice);

    const zhInfo = briaDecompositionInformation({
      ...baseCtx,
      responseLanguage: { tag: "zh", name: "Chinese", source: "current" as const },
      userMessage: "支持哪些拆层方式？",
    });
    expect(zhInfo).toContain("Nano Banana 3");
    expect(zhInfo).toContain(expectedLayerPrice);
  });
});
