import assert from "node:assert/strict";
import test from "node:test";
import { getHomePromptText, shouldSubmitHomePrompt } from "./home-prompt-panel-utils";

test("Enter obeys disabled state, composition, repeat and Shift guards", () => {
  const event = { key: "Enter", shiftKey: false, isComposing: false, repeat: false };
  assert.equal(shouldSubmitHomePrompt(event, true), true);
  assert.equal(shouldSubmitHomePrompt(event, false), false);
  for (const patch of [
    { isComposing: true },
    { keyCode: 229 },
    { repeat: true },
    { shiftKey: true },
  ]) {
    assert.equal(shouldSubmitHomePrompt({ ...event, ...patch }, true), false);
  }
});

// The capsule is submitted separately as a Skill, never flattened into the prompt.
test("inline Skills preserve surrounding prompt text without duplicating the capsule", () => {
  assert.equal(
    getHomePromptText([
      { type: "text", content: "把照片变成 " },
      { type: "skill", skillId: "photo-to-illustration" },
      { type: "text", content: "，保留构图。\n明亮一些。" },
    ]),
    "把照片变成 ，保留构图。\n明亮一些。",
  );
  assert.equal(getHomePromptText([{ type: "skill", skillId: "photo-to-illustration" }]), "");
});
