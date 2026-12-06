import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { describe, expect, it, vi } from "vitest";
import { verifyCopyWithModel } from "./generation-copy-verifier";
import { unsupportedGenerationCopy } from "./generation-tool-guard";
import type { MastraModelConfig } from "./mastra-model";
import type { EmitActionContext } from "./tool-execution";

describe("printed copy grounding", () => {
  function context(copySources: string[], verifyCopy = vi.fn()): EmitActionContext {
    return { copySources, verifyCopy } as unknown as EmitActionContext;
  }

  it.each([
    ["￥２８", "¥28"],
    ["€ 25", "EUR25"],
    ["May 12", "May   12"],
    ["5月12日", "５月１２日"],
    ["Buy one, get one", "Buy one, get one"],
    ["买一送一", "买一送一"],
  ])("accepts supplied copy %s without another model call", async (source, copy) => {
    const ctx = context([source]);
    const cards = vi.fn();
    expect(await unsupportedGenerationCopy([copy], ctx, cards)).toEqual([]);
    expect(ctx.verifyCopy).not.toHaveBeenCalled();
    expect(cards).not.toHaveBeenCalled();
  });

  it.each([
    ["May 12, 2026", "12 May 2026", "$19", "Sundays only", "Made in France"],
    ["2026年5月12日", "二〇二六年五月十二日", "19元", "仅限周日", "法国制造"],
  ])(
    "requires quoted support for each unresolved line around %s",
    async (source, equivalent, ...invented) => {
      const ctx = context(
        [source],
        vi
          .fn()
          .mockResolvedValue([
            { index: 0, supported: true, quote: source },
            ...invented.map((_, i) => ({ index: i + 1, supported: false, quote: "" })),
          ]),
      );
      const proposed = [equivalent, ...invented];
      expect(await unsupportedGenerationCopy([source, ...proposed], ctx, vi.fn())).toEqual(
        invented,
      );
      expect(ctx.verifyCopy).toHaveBeenCalledExactlyOnceWith(proposed, [source]);
    },
  );

  it("requires the whole amount or an evidence-backed verdict", async () => {
    const ctx = context(
      ["USD 120"],
      vi.fn().mockResolvedValue([{ index: 0, supported: true, quote: "USD 12 approved" }]),
    );
    expect(await unsupportedGenerationCopy(["USD 12"], ctx, vi.fn())).toEqual(["USD 12"]);
  });

  it.each([[], [{ index: 0, supported: true, quote: "" }], new Error("offline")])(
    "fails closed on unavailable evidence",
    async (value) => {
      const review = vi.fn();
      if (value instanceof Error) review.mockRejectedValue(value);
      else review.mockResolvedValue(value);
      expect(
        await unsupportedGenerationCopy(["Free shipping"], context(["Poster"], review), vi.fn()),
      ).toEqual(["Free shipping"]);
    },
  );

  it("uses selected asset text and user-stated reference cards without admitting unrelated canvas metadata", async () => {
    const ctx = context(
      ["poster"],
      vi.fn().mockResolvedValue([
        { index: 0, supported: true, quote: "USD 25" },
        { index: 1, supported: false, quote: "" },
        { index: 2, supported: false, quote: "" },
      ]),
    );
    ctx.canvasContext = {
      shapes: [
        { id: "a", props: { text: "主标题", src: "ignored-url" } },
        { id: "b", props: { text: "other poster" } },
      ],
      selectedShapeIds: ["a"],
    } as unknown as EmitActionContext["canvasContext"];
    const cards = vi.fn().mockResolvedValue(["USD 25"]);
    const missing = await unsupportedGenerationCopy(
      ["主标题", "USD 25", "other poster", "ignored-url"],
      ctx,
      cards,
    );
    expect(cards).toHaveBeenCalledExactlyOnceWith(["a"]);
    expect(missing).toEqual(["other poster", "ignored-url"]);
  });
});

it("uses one isolated verifier turn for a paraphrase before accepting its evidence", async () => {
  const source = "The doors open at noon.";
  const model = new MastraLanguageModelV2Mock({
    doGenerate: async () => ({
      content: [
        {
          type: "tool-call",
          toolCallId: "review",
          toolName: "verify_visible_copy",
          input: JSON.stringify({ results: [{ index: 0, supported: true, quote: source }] }),
        },
      ],
      finishReason: "tool-calls",
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      warnings: [],
    }),
  });
  const review = verifyCopyWithModel(
    {
      model: model as unknown as MastraModelConfig["model"],
      identity: { provider: "mock", model: "mock", protocol: "openai-chat-completions" },
    },
    new AbortController().signal,
  );
  const ctx = { copySources: [source], verifyCopy: review } as EmitActionContext;
  expect(await unsupportedGenerationCopy(["Doors open 12:00"], ctx, vi.fn())).toEqual([]);
  expect(model.doGenerateCalls).toHaveLength(1);
  expect(model.doGenerateCalls[0]).toMatchObject({
    toolChoice: { type: "tool", toolName: "verify_visible_copy" },
    maxOutputTokens: 2500,
  });
});
