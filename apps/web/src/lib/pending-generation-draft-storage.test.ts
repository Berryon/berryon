import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  createDefaultGenerationParams,
  createPendingGenerationDraft,
  shouldAutoSubmitPendingGenerationDraft,
} from "./generation-params";
import {
  discardPendingGenerationDraft,
  hasPendingGenerationDraft,
  readPendingGenerationDraft,
  savePendingGenerationDraft,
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

test("pending generation drafts survive reads and reloads until explicitly completed", () => {
  const storage = new MemoryStorage();
  const draft = createPendingGenerationDraft(
    "make a cinematic product board",
    createDefaultGenerationParams(),
  );

  savePendingGenerationDraft("project-1", draft, storage);

  assert.equal(hasPendingGenerationDraft("project-1", storage), true);
  const restored = readPendingGenerationDraft("project-1", storage);
  assert.equal(restored?.prompt, draft.prompt);
  assert.equal(restored?.params.currentModel.id, draft.params.currentModel.id);
  assert.equal(hasPendingGenerationDraft("project-1", storage), true);
  assert.deepEqual(readPendingGenerationDraft("project-1", storage), restored);
});

test("pending generation draft storage keeps serializable reference image URLs", () => {
  const storage = new MemoryStorage();
  const referenceImages = ["https://img.berryon.ai/assets/user/reference.png"];
  const draft = createPendingGenerationDraft(
    "use this reference",
    createDefaultGenerationParams(),
    {
      recipe: { recipeId: "recipe-1", inputKind: "image-required" },
      referenceImages,
    },
  );

  savePendingGenerationDraft("project-1", draft, storage);

  const restored = readPendingGenerationDraft("project-1", storage);
  assert.equal(restored?.prompt, draft.prompt);
  assert.equal(restored?.recipe?.inputKind, "image-required");
  assert.deepEqual(restored?.referenceImages, referenceImages);
});

test("pending generation draft storage preserves Midjourney controls", () => {
  const storage = new MemoryStorage();
  const params = {
    ...createDefaultGenerationParams(),
    midjourneyOptions: { hd: true, raw: true, referenceStrength: 2.4 },
  };

  savePendingGenerationDraft(
    "project-midjourney",
    createPendingGenerationDraft("editorial campaign", params),
    storage,
  );

  assert.deepEqual(
    readPendingGenerationDraft("project-midjourney", storage)?.params.midjourneyOptions,
    { hd: true, raw: true, referenceStrength: 2.4 },
  );
});

test("pending generation drafts can be discarded before route restoration", () => {
  const storage = new MemoryStorage();
  const draft = createPendingGenerationDraft(
    "make a cinematic product board",
    createDefaultGenerationParams(),
  );

  savePendingGenerationDraft("project-1", draft, storage);
  discardPendingGenerationDraft("project-1", storage);

  assert.equal(readPendingGenerationDraft("project-1", storage), null);
});

test("storage failure is explicit and blocked reads do not crash the canvas", () => {
  const storage = {
    getItem() {
      throw new Error("denied");
    },
    setItem() {
      throw new Error("full");
    },
    removeItem() {
      throw new Error("denied");
    },
  };
  assert.equal(
    savePendingGenerationDraft(
      "p",
      createPendingGenerationDraft("prompt", createDefaultGenerationParams()),
      storage,
    ),
    false,
  );
  assert.equal(hasPendingGenerationDraft("p", storage), false);
  assert.doesNotThrow(() => discardPendingGenerationDraft("p", storage));
});

test("claimed drafts retain every field but cannot automatically submit on reload", () => {
  const storage = new MemoryStorage();
  const draft = {
    ...createPendingGenerationDraft("prompt", createDefaultGenerationParams(), {
      referenceImages: ["https://example.com/image.png"],
    }),
    autoSubmit: false,
  };
  savePendingGenerationDraft("p", draft, storage);
  assert.deepEqual(readPendingGenerationDraft("p", storage), draft);
});

test("Agent Skill drafts survive the startup handoff with optional references", () => {
  const storage = new MemoryStorage();
  const draft = {
    ...createPendingGenerationDraft("", createDefaultGenerationParams()),
    mode: "agent" as const,
    skill: { skillId: "photo-to-crayon", title: "Crayon" },
    referenceImages: ["https://example.com/photo.png"],
  };
  assert.equal(savePendingGenerationDraft("agent", draft, storage), true);
  assert.deepEqual(readPendingGenerationDraft("agent", storage)?.skill, draft.skill);
  assert.equal(readPendingGenerationDraft("agent", storage)?.mode, "agent");
  assert.equal(shouldAutoSubmitPendingGenerationDraft(draft), true);
  assert.equal(shouldAutoSubmitPendingGenerationDraft({ ...draft, referenceImages: [] }), true);
  assert.equal(
    shouldAutoSubmitPendingGenerationDraft({
      ...draft,
      referenceImages: [...draft.referenceImages, "https://example.com/second.png"],
    }),
    true,
  );
});

test("a pending Agent draft keeps its other fields when its skill is obsolete", () => {
  const storage = new MemoryStorage();
  const draft = {
    ...createPendingGenerationDraft("keep me", createDefaultGenerationParams()),
    mode: "agent" as const,
  };
  savePendingGenerationDraft(
    "p",
    { ...draft, skill: { skillId: "ascii-art-generator", title: "ASCII" } },
    storage,
  );
  assert.deepEqual(readPendingGenerationDraft("p", storage), draft);
});

test("a deliverable alone survives the project handoff and can auto-submit", () => {
  const storage = new MemoryStorage();
  const draft = {
    ...createPendingGenerationDraft("", createDefaultGenerationParams()),
    mode: "agent" as const,
    skill: { skillId: "logo-brand-board", title: "Brand board" },
  };
  savePendingGenerationDraft("board", draft, storage);
  const restored = readPendingGenerationDraft("board", storage);
  assert.ok(restored);
  assert.deepEqual(restored.skill, draft.skill);
  assert.ok(shouldAutoSubmitPendingGenerationDraft(restored));
});
