import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  clearAgentSubmission,
  createAgentSubmissionFingerprint,
  getAgentSubmissionId,
} from "./agent-submission";

class MemoryStorage {
  private readonly values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

test("uncertain retries reuse an id for the same fingerprint", () => {
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  clearAgentSubmission("submission-test");
  const first = getAgentSubmissionId("submission-test", "fingerprint-a");
  assert.equal(getAgentSubmissionId("submission-test", "fingerprint-a"), first);
  assert.equal(JSON.parse(storage.getItem("berryon-agent-submission:submission-test")!).id, first);
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

test("clearing or changing the draft fingerprint creates a new id", () => {
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  clearAgentSubmission("submission-test");
  const first = getAgentSubmissionId("submission-test", "fingerprint-a");
  clearAgentSubmission("submission-test");
  const afterClear = getAgentSubmissionId("submission-test", "fingerprint-a");
  const afterEdit = getAgentSubmissionId("submission-test", "fingerprint-b");
  assert.notEqual(afterClear, first);
  assert.notEqual(afterEdit, afterClear);
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

test("history aliases and missing optional values retain the same submission fingerprint", () => {
  const first = createAgentSubmissionFingerprint({
    content: [
      {
        type: "references",
        items: [{ id: "photo", label: "Image 1", url: "https://example.com/a.png" }],
      },
    ],
  });
  const restored = createAgentSubmissionFingerprint({
    content: [
      {
        type: "references",
        items: [{ id: "composer:photo", label: "参考图 1", url: "https://example.com/a.png" }],
      },
    ],
  });
  assert.equal(restored, first);
});
