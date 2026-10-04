import assert from "node:assert/strict";
import test from "node:test";
import { clearReviewDraft, readReviewDraft, writeReviewDraft } from "./review-drafts";

test("successful edits drop their draft so reopening edits the latest comment; failures retain the exact mutation", () => {
  const saved = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
      removeItem: (key: string) => saved.delete(key),
    },
  });
  try {
    const first = readReviewDraft("comment", "Original text");
    assert.equal(first.body, "Original text");
    const pending = { ...first, body: "Updated text", locked: true };
    writeReviewDraft("comment", pending);
    assert.deepEqual(readReviewDraft("comment", "Original text"), pending);
    clearReviewDraft("comment");
    const second = readReviewDraft("comment", "Updated text");
    assert.equal(second.body, "Updated text");
    assert.notEqual(second.clientMutationId, first.clientMutationId);
    writeReviewDraft("anonymous", pending);
    assert.deepEqual(readReviewDraft("signed-in", "", "anonymous"), pending);
    assert.equal(saved.has("anonymous"), false);
    assert.deepEqual(readReviewDraft("different-user", "Their own text").body, "Their own text");
  } finally {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});
