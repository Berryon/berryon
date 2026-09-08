import assert from "node:assert/strict";
import test from "node:test";
import {
  readDirectGenerationPreferences,
  writeDirectGenerationPreferences,
} from "./agent-direct-generation-preferences";
import { DEFAULT_MODEL, DEFAULT_VIDEO_MODEL } from "./ai-store-constants";

class MemoryStorage implements Pick<Storage, "getItem" | "setItem"> {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

function withStorage(block: () => void): void {
  const storage = new MemoryStorage();
  const windowShim = globalThis as typeof globalThis & { localStorage?: Storage };
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalStorage = Object.getOwnPropertyDescriptor(windowShim, "localStorage");
  // The storage modules guard on `typeof window`, so expose a window shim in Node.
  Object.defineProperty(globalThis, "window", { configurable: true, value: globalThis });
  Object.defineProperty(windowShim, "localStorage", { configurable: true, value: storage });
  try {
    block();
  } finally {
    if (originalStorage) Object.defineProperty(windowShim, "localStorage", originalStorage);
    else
      Object.defineProperty(windowShim, "localStorage", { configurable: true, value: undefined });
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Object.defineProperty(globalThis, "window", { configurable: true, value: undefined });
  }
}

test("direct generation preferences persist per project and round-trip", () => {
  withStorage(() => {
    writeDirectGenerationPreferences("project-a", {
      image: {
        modelId: DEFAULT_MODEL.id,
        aspectRatio: "16:9",
        imageSize: "1K",
        numberOfImages: 2,
        quality: "high",
        width: undefined,
        height: undefined,
        midjourneyOptions: { hd: false, raw: false, referenceStrength: 0.8 },
      },
      video: {
        modelId: DEFAULT_VIDEO_MODEL.id,
        videoAspectRatio: "16:9",
        videoInputMode: "first-frame",
        videoDuration: 5,
        videoResolution: "720p",
      },
    });

    const read = readDirectGenerationPreferences();
    assert.deepEqual(read.byProject["project-a"], {
      image: {
        modelId: DEFAULT_MODEL.id,
        aspectRatio: "16:9",
        imageSize: "1K",
        numberOfImages: 2,
        quality: "high",
        width: undefined,
        height: undefined,
        midjourneyOptions: { hd: false, raw: false, referenceStrength: 0.8 },
      },
      video: {
        modelId: DEFAULT_VIDEO_MODEL.id,
        videoAspectRatio: "16:9",
        videoInputMode: "first-frame",
        videoDuration: 5,
        videoResolution: "720p",
      },
    });
  });
});

test("direct generation preferences drop corrupt entries", () => {
  withStorage(() => {
    window.localStorage.setItem(
      "berryon:chat-direct-generation-preferences",
      JSON.stringify({
        version: 1,
        byProject: {
          "project-good": {
            image: {
              modelId: DEFAULT_MODEL.id,
              aspectRatio: "1:1",
              imageSize: "1K",
              numberOfImages: 1,
            },
            video: {
              modelId: DEFAULT_VIDEO_MODEL.id,
              videoAspectRatio: "auto",
              videoInputMode: "first-frame",
              videoDuration: 5,
            },
          },
          "project-bad": {
            image: {
              modelId: "not-a-model",
              aspectRatio: "1:1",
              imageSize: "1K",
              numberOfImages: 1,
            },
            video: {
              modelId: DEFAULT_VIDEO_MODEL.id,
              videoAspectRatio: "auto",
              videoInputMode: "first-frame",
              videoDuration: 5,
            },
          },
        },
      }),
    );

    const read = readDirectGenerationPreferences();
    assert.ok(read.byProject["project-good"]);
    assert.equal(read.byProject["project-bad"], undefined);
  });
});
