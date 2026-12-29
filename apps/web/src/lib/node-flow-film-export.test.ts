import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { createNodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";
import { exportNodeFlowTimelineFilm } from "./node-flow-film-export";
import { buildNodeFlowTimeline } from "./node-flow-timeline";

test("cancelling a live MP4 stops frame submission and releases the video and encoder", async () => {
  const controller = new AbortController();
  let encoded = 0,
    closed = 0,
    released = 0,
    framesClosed = 0;
  const video = Object.assign(new EventTarget(), {
    duration: 1,
    readyState: 4,
    videoWidth: 720,
    videoHeight: 1280,
    pause() {},
    load() {
      released++;
    },
    removeAttribute() {},
    play: async () => {},
  });
  Object.defineProperty(video, "currentTime", {
    set: () => queueMicrotask(() => video.dispatchEvent(new Event("seeked"))),
  });
  const canvas = { getContext: () => ({ fillRect() {}, drawImage() {}, save() {}, restore() {} }) };
  class Encoder {
    static async isConfigSupported() {
      return { supported: true };
    }
    configure() {}
    encode() {
      encoded++;
    }
    close() {
      closed++;
    }
  }
  const mocks: Record<string, unknown> = {
    window: { location: new URL("http://localhost/") },
    document: {
      documentElement: {},
      createElement: (tag: string) => (tag === "video" ? video : canvas),
    },
    fetch: async () => new Response(null, { status: 404 }),
    VideoEncoder: Encoder,
    AudioEncoder: Encoder,
    VideoFrame: class {
      close() {
        framesClosed++;
      }
    },
    AudioData: class {},
    OfflineAudioContext: class {},
  };
  const original = Object.entries(mocks).map(
    ([key]) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const,
  );
  try {
    for (const [key, value] of Object.entries(mocks))
      Object.defineProperty(globalThis, key, { value, configurable: true });
    const doc = createNodeFlowDocument();
    doc.nodes.push(
      createNodeFlowNode(
        "video",
        { x: 0, y: 0 },
        { id: "v", media: { id: "media", url: "https://cdn.test/video.mp4", duration: 1 } },
      ),
    );
    let atCancel = 0;
    await assert.rejects(
      exportNodeFlowTimelineFilm(
        buildNodeFlowTimeline(doc),
        (progress) => {
          if (progress.phase === "rendering" && encoded > 0 && !controller.signal.aborted) {
            atCancel = encoded;
            controller.abort();
          }
        },
        { signal: controller.signal },
      ),
      { name: "AbortError" },
    );
    await wait(80);
    assert.ok(atCancel >= 1 && atCancel < 30);
    assert.equal(encoded, atCancel);
    assert.equal(framesClosed, encoded);
    assert.equal(released, 1);
    assert.equal(closed, 1);
  } finally {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
