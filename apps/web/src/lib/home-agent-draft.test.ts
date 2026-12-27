import { strict as assert } from "node:assert";
import { test } from "node:test";
import { AGENT_DELIVERABLE_SKILL_IDS, AGENT_EFFECT_SKILL_IDS } from "@repo/shared";
import {
  removeUnsupportedComposerSkills,
  serializeComposerDocument,
} from "../components/canvas/chat-composer-document";
import { createDefaultGenerationParams, createPendingGenerationDraft } from "./generation-params";
import { readHomeAgentDraft, resolveHomeLaunch, saveHomeAgentDraft } from "./home-agent-draft";
import {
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

test("a guest can resume an edited launch after sign-in without replaying the original brief", () => {
  const intent = {
    source: "marketing",
    toolSlug: "photo-to-crayon",
    prompt: "Original poster",
    modelId: "gpt-image-2.5-flare",
    params: { aspectRatio: "3:4" },
    requiresUpload: false,
  };
  const encoded = encodeURIComponent(JSON.stringify(intent));
  const initial = new URLSearchParams({ intent: encoded });
  const returned = new URLSearchParams({ intent: encoded, resumeDraft: "1" });
  const fresh = resolveHomeLaunch(initial, null);
  assert.equal(fresh.prompt, intent.prompt);
  assert.deepEqual(fresh.fresh, intent);
  withSessionStorage(new MemoryStorage(), () => {
    for (const prompt of ["Edited poster", ""]) {
      const draft = {
        prompt,
        launchIntent: fresh.launchIntent,
        skill: { skillId: intent.toolSlug, title: "Crayon" },
        referenceImages: ["https://cdn.example/shoe.png"],
      };
      saveHomeAgentDraft(draft);
      const restored = readHomeAgentDraft();
      assert.deepEqual(restored, draft);
      const resume = resolveHomeLaunch(returned, restored);
      assert.equal(resume.fresh, null);
      assert.equal(resume.prompt, prompt);
      assert.deepEqual(resume.referenceImages, draft.referenceImages);
      assert.deepEqual(resolveHomeLaunch(returned, null).fresh, intent);
      assert.deepEqual(resume.generationIntent, intent);
      assert.equal(resolveHomeLaunch(initial, restored).prompt, intent.prompt);
    }
  });
});

test("a new agent CTA starts with its own brief and references even after an identical launch", () => {
  const intent = { source: "marketing", mode: "agent", toolSlug: "photo-to-crayon" };
  const encoded = encodeURIComponent(JSON.stringify(intent));
  const previous = {
    launchIntent: encoded,
    prompt: "Old draft",
    skill: null,
    referenceImages: ["https://cdn.example/old.png"],
  };
  const fresh = resolveHomeLaunch(new URLSearchParams({ intent: encoded }), previous);
  assert.deepEqual(fresh.fresh, intent);
  assert.equal(fresh.prompt, "");
  assert.deepEqual(fresh.referenceImages, []);
  const otherModel = resolveHomeLaunch(
    new URLSearchParams({
      intent: encodeURIComponent(JSON.stringify({ source: "marketing", modelId: "new-model" })),
    }),
    previous,
  );
  assert.equal(otherModel.prompt, previous.prompt);
  assert.deepEqual(otherModel.referenceImages, previous.referenceImages);
});

test("restoring a home draft drops an obsolete skill and keeps text and references", () => {
  withSessionStorage(new MemoryStorage(), () => {
    const draft = {
      prompt: "keep me",
      referenceImages: ["https://example.com/a.png"],
      skill: { skillId: "ascii-art-generator", title: "ASCII" },
    };
    saveHomeAgentDraft(draft);
    assert.deepEqual(readHomeAgentDraft(), { ...draft, skill: null });
  });
});

test("catalog selections round trip across home, pending draft and editor", () => {
  for (const skillId of [...AGENT_EFFECT_SKILL_IDS, ...AGENT_DELIVERABLE_SKILL_IDS]) {
    const skill = { skillId, title: "Fixture", version: "v1" };
    const home = { prompt: "my notes", skill, referenceImages: [] };
    withSessionStorage(new MemoryStorage(), () => {
      saveHomeAgentDraft(home);
      assert.deepEqual(readHomeAgentDraft(), home);
    });
    const pending = {
      ...createPendingGenerationDraft(home.prompt, createDefaultGenerationParams()),
      skill,
      mode: "agent" as const,
    };
    const storage = new MemoryStorage();
    savePendingGenerationDraft("project", pending, storage);
    const restored = readPendingGenerationDraft("project", storage);
    assert.deepEqual(restored?.skill, skill);
    const doc = serializeComposerDocument(
      removeUnsupportedComposerSkills({
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "composerSkill", attrs: restored?.skill }] },
        ],
      }),
    );
    assert.deepEqual(doc.content, [{ type: "skill", skillId }]);
    assert.deepEqual(doc.skill, skill);
  }
});
