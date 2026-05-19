import { strict as assert } from "node:assert";
import { test } from "node:test";
import { submitPendingGenerationDraft } from "./auto-generation-submit";

test("submitPendingGenerationDraft restores the canvas prompt when auto-submit fails", async () => {
  const calls: string[] = [];

  const result = await submitPendingGenerationDraft({
    draft: { prompt: "make a cinematic product board" },
    clearPendingGenerationDraft: () => calls.push("clear"),
    handleGenerate: async () => false,
    restorePrompt: (prompt) => calls.push(`prompt:${prompt}`),
  });

  assert.equal(result, "restored");
  assert.deepEqual(calls, ["clear", "prompt:make a cinematic product board"]);
});

test("submitPendingGenerationDraft leaves the canvas prompt empty after submit succeeds", async () => {
  const calls: string[] = [];

  const result = await submitPendingGenerationDraft({
    draft: { prompt: "make a cinematic product board" },
    clearPendingGenerationDraft: () => calls.push("clear"),
    handleGenerate: async () => true,
    restorePrompt: (prompt) => calls.push(`prompt:${prompt}`),
  });

  assert.equal(result, "submitted");
  assert.deepEqual(calls, ["clear"]);
});
