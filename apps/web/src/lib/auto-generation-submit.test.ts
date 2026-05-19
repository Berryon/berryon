import { strict as assert } from "node:assert";
import { test } from "node:test";
import { submitPendingGenerationDraft } from "./auto-generation-submit";

test("submitPendingGenerationDraft restores the prompt when auto-submit fails", async () => {
  const calls: string[] = [];

  const result = await submitPendingGenerationDraft({
    draft: { prompt: "make a cinematic product board" },
    clearPendingGenerationDraft: () => calls.push("clear"),
    handleGenerate: async () => false,
    setComposerDraft: (prompt) => calls.push(`draft:${prompt}`),
    openPanel: () => calls.push("open"),
  });

  assert.equal(result, "opened");
  assert.deepEqual(calls, ["clear", "draft:make a cinematic product board", "open"]);
});

test("submitPendingGenerationDraft leaves the composer closed after submit succeeds", async () => {
  const calls: string[] = [];

  const result = await submitPendingGenerationDraft({
    draft: { prompt: "make a cinematic product board" },
    clearPendingGenerationDraft: () => calls.push("clear"),
    handleGenerate: async () => true,
    setComposerDraft: (prompt) => calls.push(`draft:${prompt}`),
    openPanel: () => calls.push("open"),
  });

  assert.equal(result, "submitted");
  assert.deepEqual(calls, ["clear"]);
});
