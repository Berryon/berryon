import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createDefaultGenerationParams, createPendingGenerationDraft } from "./generation-params";
import {
  discardPendingGenerationDraft,
  hasPendingGenerationDraft,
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

  assert.equal(hasPendingGenerationDraft("project-1", storage), true);
  const restored = takePendingGenerationDraft("project-1", storage);
  assert.equal(restored?.prompt, draft.prompt);
  assert.equal(restored?.params.currentModel.id, draft.params.currentModel.id);
  assert.equal(hasPendingGenerationDraft("project-1", storage), false);
  assert.equal(takePendingGenerationDraft("project-1", storage), null);
});

test("pending generation draft storage drops files but keeps serializable draft data", () => {
  const storage = new MemoryStorage();
  const draft = createPendingGenerationDraft(
    "use this reference",
    createDefaultGenerationParams(),
    {
      recipe: { recipeId: "recipe-1", inputKind: "image-required" },
      referenceFiles: [{ name: "reference.png" }] as File[],
    },
  );

  savePendingGenerationDraft("project-1", draft, storage);

  const restored = takePendingGenerationDraft("project-1", storage);
  assert.equal(restored?.prompt, draft.prompt);
  assert.equal(restored?.recipe?.inputKind, "image-required");
  assert.equal(restored?.referenceFiles, undefined);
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
