import assert from "node:assert/strict";
import test from "node:test";
import { getGenerationSubmissionKey } from "./generation-submission-attempt";

test("uncertain submissions and reloads reuse one key; edits and accepted tasks start new attempts", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
  const input = { projectId: "p", prompt: "original" };
  const first = getGenerationSubmissionKey(input, "image", storage);
  assert.equal(getGenerationSubmissionKey(input, "image", storage).id, first.id);
  const edited = getGenerationSubmissionKey({ ...input, prompt: "edited" }, "image", storage);
  assert.notEqual(edited.id, first.id);
  first.complete();
  assert.equal(values.size, 1);
  edited.complete();
  assert.equal(values.size, 0);
  assert.notEqual(getGenerationSubmissionKey(input, "image", storage).id, first.id);
});
