import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readHomeAgentDraft, saveHomeAgentDraft } from "./home-agent-draft";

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

function withSessionStorage<T>(storage: MemoryStorage, callback: () => T) {
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: storage });
  try {
    return callback();
  } finally {
    delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  }
}

test("home draft round trips skill, text, and valid ready reference URLs", () => {
  const draft = {
    prompt: "make it editorial",
    skill: { skillId: "photo-to-crayon", title: "Crayon Drawing" },
    referenceImages: ["https://cdn.example/a.png", "https://cdn.example/b.png"],
  };
  const restored = withSessionStorage(new MemoryStorage(), () => {
    saveHomeAgentDraft(draft);
    return readHomeAgentDraft();
  });
  assert.deepEqual(restored, draft);
});

test("home draft rejects corrupt shape and filters unusable URLs", () => {
  const storage = new MemoryStorage();
  withSessionStorage(storage, () => {
    storage.setItem(
      "berryon:home-agent-draft",
      JSON.stringify({
        prompt: "x",
        skill: null,
        referenceImages: ["https://ok.test/a", "file:///bad", 3],
      }),
    );
    assert.deepEqual(readHomeAgentDraft(), {
      prompt: "x",
      skill: null,
      referenceImages: ["https://ok.test/a"],
    });
    storage.setItem(
      "berryon:home-agent-draft",
      JSON.stringify({ prompt: "x", skill: { skillId: 1, title: "bad" }, referenceImages: [] }),
    );
    assert.equal(readHomeAgentDraft(), null);
    storage.setItem("berryon:home-agent-draft", "{");
    assert.equal(readHomeAgentDraft(), null);
  });
});
