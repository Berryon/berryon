import assert from "node:assert/strict";
import test from "node:test";
import {
  AGENT_MODEL_PREFERENCES_STORAGE_KEY,
  getDefaultAgentModelPreferences,
  readAgentModelPreferences,
  writeAgentModelPreferences,
} from "./agent-model-preferences";
import { DEFAULT_MODEL, DEFAULT_VIDEO_MODEL, IMAGE_MODELS } from "./ai-store-constants";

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

test("agent model preferences default to auto with the default models", () => {
  const defaults = getDefaultAgentModelPreferences();
  assert.equal(defaults.mediaMode, "image");
  assert.equal(defaults.autoModel, true);
  assert.deepEqual(defaults.imageModelIds, [DEFAULT_MODEL.id]);
  assert.deepEqual(defaults.videoModelIds, [DEFAULT_VIDEO_MODEL.id]);
});

test("agent model preferences persist per project and round-trip", () => {
  withStorage(() => {
    const secondImageModel = IMAGE_MODELS[1];
    assert.ok(secondImageModel);

    writeAgentModelPreferences("project-a", {
      mediaMode: "video",
      autoModel: false,
      imageModelIds: [secondImageModel.id],
      videoModelIds: [DEFAULT_VIDEO_MODEL.id],
    });
    writeAgentModelPreferences("project-b", {
      mediaMode: "image",
      autoModel: true,
      imageModelIds: [DEFAULT_MODEL.id],
      videoModelIds: [DEFAULT_VIDEO_MODEL.id],
    });

    const read = readAgentModelPreferences();
    assert.deepEqual(read.byProject["project-a"], {
      mediaMode: "video",
      autoModel: false,
      imageModelIds: [secondImageModel.id],
      videoModelIds: [DEFAULT_VIDEO_MODEL.id],
    });
    assert.deepEqual(read.byProject["project-b"], {
      mediaMode: "image",
      autoModel: true,
      imageModelIds: [DEFAULT_MODEL.id],
      videoModelIds: [DEFAULT_VIDEO_MODEL.id],
    });
  });
});

test("agent model preferences ignore unknown or corrupt entries", () => {
  withStorage(() => {
    window.localStorage.setItem(
      AGENT_MODEL_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        byProject: {
          "project-good": {
            mediaMode: "image",
            autoModel: false,
            imageModelIds: ["gpt-image-1.5", DEFAULT_MODEL.id, "not-a-model"],
            videoModelIds: ["seedance-v1.5-pro", DEFAULT_VIDEO_MODEL.id],
          },
          "project-bad": {
            mediaMode: "hologram",
            autoModel: true,
            imageModelIds: [DEFAULT_MODEL.id],
            videoModelIds: [DEFAULT_VIDEO_MODEL.id],
          },
        },
      }),
    );

    const read = readAgentModelPreferences();
    assert.deepEqual(read.byProject["project-good"], {
      mediaMode: "image",
      autoModel: false,
      imageModelIds: [DEFAULT_MODEL.id],
      videoModelIds: [DEFAULT_VIDEO_MODEL.id],
    });
    assert.equal(read.byProject["project-bad"], undefined);
  });
});

test("agent model preferences tolerate storage failures", () => {
  const storage = new MemoryStorage();
  const windowShim = globalThis as typeof globalThis & { localStorage?: Storage };
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalStorage = Object.getOwnPropertyDescriptor(windowShim, "localStorage");
  Object.defineProperty(globalThis, "window", { configurable: true, value: globalThis });
  Object.defineProperty(windowShim, "localStorage", { configurable: true, value: storage });
  try {
    // Simulate a throwing getter after write succeeded.
    const thrower = {
      getItem(): string | null {
        throw new Error("storage unavailable");
      },
      setItem(): void {
        throw new Error("storage unavailable");
      },
    } satisfies Pick<Storage, "getItem" | "setItem">;
    Object.defineProperty(windowShim, "localStorage", {
      configurable: true,
      value: thrower,
    });

    assert.deepEqual(readAgentModelPreferences(), { version: 1, byProject: {} });
    writeAgentModelPreferences("project-a", getDefaultAgentModelPreferences());
  } finally {
    if (originalStorage) Object.defineProperty(windowShim, "localStorage", originalStorage);
    else
      Object.defineProperty(windowShim, "localStorage", { configurable: true, value: undefined });
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Object.defineProperty(globalThis, "window", { configurable: true, value: undefined });
  }
});
