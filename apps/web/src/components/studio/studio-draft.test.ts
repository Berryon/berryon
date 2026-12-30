import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { clearStudioDraft, readStudioDraft, saveStudioDraft } from "./studio-draft";
import {
  DEFAULT_LONG_IMAGE_OPTIONS,
  DEFAULT_MIDJOURNEY_OPTIONS,
  getStudioDefaults,
} from "./studio-models";

class MemoryStorage implements Storage {
  private readonly store = new Map<string, string>();
  get length() {
    return this.store.size;
  }
  clear() {
    this.store.clear();
  }
  getItem(key: string) {
    return this.store.get(key) ?? null;
  }
  key(index: number) {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.store.delete(key);
  }
  setItem(key: string, value: string) {
    this.store.set(key, value);
  }
}

const originalWindow = globalThis.window;

afterEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: originalWindow,
  });
});

function installStorage() {
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { sessionStorage: storage },
  });
  return storage;
}

const SAMPLE_DRAFT = {
  kind: "video" as const,
  prompt: "Warm bathroom sunlight UGC product clip",
  videoModelId: "muse-video-2",
  imageModelId: "nano-banana-3",
  videoComposerMode: "frames" as const,
  videoAspectRatio: "9:16" as const,
  videoDuration: 8,
  videoResolution: "720p" as const,
  videoAudio: true,
  imageAspectRatio: "3:4" as const,
  imageSize: "2K" as const,
  imageQuality: "high" as const,
  imageCount: 4,
  imageBackground: "transparent" as const,
  imageWidth: 1024,
  imageHeight: 1536,
  midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
  longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
};

describe("studio-draft", () => {
  it("restores live defaults for retired selections without losing the prompt", () => {
    installStorage();
    saveStudioDraft({
      ...SAMPLE_DRAFT,
      videoModelId: "seedance-v1.5-pro",
      imageModelId: "gpt-image-1.5",
    });
    const draft = readStudioDraft();
    assert.equal(draft?.videoModelId, getStudioDefaults().videoModelId);
    assert.equal(draft?.imageModelId, getStudioDefaults().imageModelId);
    assert.equal(draft?.prompt, SAMPLE_DRAFT.prompt);
  });
  it("drops PixVerse auto when a draft restores without reference files", () => {
    installStorage();
    saveStudioDraft({
      ...SAMPLE_DRAFT,
      videoModelId: "pixverse-v7",
      videoComposerMode: "reference",
      videoAspectRatio: "auto",
    });
    assert.equal(readStudioDraft()?.videoAspectRatio, "9:16");
  });

  it("persists, reads, expires, and clears full composer drafts", () => {
    installStorage();
    saveStudioDraft(SAMPLE_DRAFT);

    const loaded = readStudioDraft();
    assert.ok(loaded);
    assert.equal(loaded.prompt, SAMPLE_DRAFT.prompt);
    assert.equal(loaded.imageCount, 4);
    assert.equal(loaded.imageBackground, "transparent");
    assert.equal(loaded.videoComposerMode, "frames");

    const expired = readStudioDraft(loaded.savedAt + 31 * 60 * 1000);
    assert.equal(expired, null);

    saveStudioDraft({ ...SAMPLE_DRAFT, kind: "image" });
    clearStudioDraft();
    assert.equal(readStudioDraft(), null);
  });

  it("sanitizes malformed nested fields and migrates legacy v1 drafts", () => {
    const storage = installStorage();
    const now = Date.now();
    storage.setItem(
      "berryon:studio:composer-draft:v2",
      JSON.stringify({
        kind: "image",
        prompt: "Test prompt",
        savedAt: now,
        imageCount: 99,
        imageWidth: -10,
        imageHeight: 1024.5,
        midjourneyOptions: { hd: "yes", raw: true, referenceStrength: "bad" },
        longImageOptions: { skill: "invalid", length: "long", singleRole: "weird" },
      }),
    );

    const sanitized = readStudioDraft(now);
    assert.ok(sanitized);
    assert.equal(sanitized.imageCount, 4);
    assert.equal(sanitized.imageWidth, undefined);
    assert.equal(sanitized.imageHeight, undefined);
    assert.equal(sanitized.midjourneyOptions.hd, false);
    assert.equal(sanitized.midjourneyOptions.raw, true);
    assert.equal(sanitized.midjourneyOptions.referenceStrength, 1);
    assert.equal(sanitized.longImageOptions.skill, "ecommerce");
    assert.equal(sanitized.longImageOptions.length, "long");
    assert.equal(sanitized.longImageOptions.singleRole, "subject");

    storage.clear();
    storage.setItem(
      "berryon:studio:composer-draft:v1",
      JSON.stringify({
        kind: "video",
        prompt: "Legacy draft",
        videoModelId: "happywan",
        videoDuration: 10,
        savedAt: now,
      }),
    );
    const migrated = readStudioDraft(now);
    assert.ok(migrated);
    assert.equal(migrated.prompt, "Legacy draft");
    assert.equal(migrated.videoModelId, "happywan");
    assert.equal(migrated.videoDuration, 10);
    assert.equal(storage.getItem("berryon:studio:composer-draft:v1"), null);
    assert.ok(storage.getItem("berryon:studio:composer-draft:v2"));
  });

  it("drops corrupted storage payloads safely", () => {
    const storage = installStorage();
    storage.setItem("berryon:studio:composer-draft:v2", "{bad-json");
    assert.equal(readStudioDraft(), null);
  });
});
