import assert from "node:assert/strict";
import test from "node:test";
import { insertPromptToken } from "./insert-prompt-token";

test("inserts a reference token into an empty prompt with trailing space", () => {
  assert.deepEqual(insertPromptToken("", "@image1"), {
    nextCursor: 8,
    nextPrompt: "@image1 ",
  });
});

test("appends with a leading space when cursor is at end of non-empty text", () => {
  assert.deepEqual(insertPromptToken("Slow push-in on", "@image1"), {
    nextCursor: 24,
    nextPrompt: "Slow push-in on @image1 ",
  });
});

test("inserts cleanly in the middle without doubling adjacent spaces", () => {
  assert.deepEqual(insertPromptToken("Follow  through rain", "@video1", { end: 7, start: 7 }), {
    nextCursor: 14,
    nextPrompt: "Follow @video1 through rain",
  });
});

test("replaces a selected range and preserves surrounding spacing", () => {
  assert.deepEqual(insertPromptToken("Play MUSIC softly", "@audio1", { end: 10, start: 5 }), {
    nextCursor: 12,
    nextPrompt: "Play @audio1 softly",
  });
});
