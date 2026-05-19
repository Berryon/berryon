import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createDefaultGenerationParams, createPendingGenerationDraft } from "./generation-params";
import {
  discardPendingGenerationDraft,
  savePendingGenerationDraft,
  takePendingGenerationDraft,
} from "./pending-generation-draft-storage";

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

test("pending generation drafts survive a route reload boundary once", () => {
  const storage = new MemoryStorage();
  const draft = createPendingGenerationDraft(
    "make a cinematic product board",
    createDefaultGenerationParams(),
  );

  savePendingGenerationDraft("project-1", draft, storage);

  const restored = takePendingGenerationDraft("project-1", storage);
  assert.equal(restored?.prompt, draft.prompt);
  assert.equal(restored?.params.currentModel.id, draft.params.currentModel.id);
  assert.equal(takePendingGenerationDraft("project-1", storage), null);
});

test("pending generation draft storage skips file-backed drafts", () => {
  const storage = new MemoryStorage();
  const draft = createPendingGenerationDraft(
    "use this reference",
    createDefaultGenerationParams(),
    {
      referenceFile: { name: "reference.png" } as File,
    },
  );

  savePendingGenerationDraft("project-1", draft, storage);

  assert.equal(takePendingGenerationDraft("project-1", storage), null);
});

test("pending generation drafts can be discarded before route restoration", () => {
  const storage = new MemoryStorage();
  const draft = createPendingGenerationDraft(
    "make a cinematic product board",
    createDefaultGenerationParams(),
  );

  savePendingGenerationDraft("project-1", draft, storage);
  discardPendingGenerationDraft("project-1", storage);

  assert.equal(takePendingGenerationDraft("project-1", storage), null);
});
