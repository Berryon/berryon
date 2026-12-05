import assert from "node:assert/strict";
import test from "node:test";
import {
  captureNodeFlowVideoFrame,
  clampNodeFlowFrameTime,
  createNodeFlowFrameFileName,
} from "./node-flow-frame";

type Listener = () => void;

interface FakeVideoOptions {
  duration?: number;
  videoWidth?: number;
  videoHeight?: number;
  metadata?: "ok" | "error";
  seek?: "ok" | "never" | "error";
}

interface FakeVideo {
  video: HTMLVideoElement;
  calls: string[];
  listeners: Map<string, Set<Listener>>;
  dispatch: (type: string) => void;
}

function fakeVideo(options: FakeVideoOptions = {}): FakeVideo {
  const listeners = new Map<string, Set<Listener>>();
  const calls: string[] = [];
  const state = {
    currentTime: 0,
    seeking: false,
    duration: options.duration ?? 4,
    videoWidth: options.videoWidth ?? 640,
    videoHeight: options.videoHeight ?? 360,
  };
  const dispatch = (type: string) => {
    for (const listener of listeners.get(type) ?? []) listener();
  };
  let src = "";
  const video = {
    crossOrigin: "",
    muted: false,
    playsInline: false,
    preload: "",
    get src() {
      return src;
    },
    set src(value: string) {
      src = value;
      calls.push("src");
      queueMicrotask(() => {
        if (options.metadata === "error") dispatch("error");
        else dispatch("loadedmetadata");
      });
    },
    get currentTime() {
      return state.currentTime;
    },
    set currentTime(value: number) {
      state.currentTime = value;
      const seek = options.seek ?? "ok";
      // Browsers set `seeking` synchronously; the event/error arrives asynchronously.
      state.seeking = true;
      queueMicrotask(() => {
        if (seek === "ok") {
          state.seeking = false;
          dispatch("seeked");
        } else if (seek === "error") dispatch("error");
      });
    },
    get seeking() {
      return state.seeking;
    },
    get duration() {
      return state.duration;
    },
    get videoWidth() {
      return state.videoWidth;
    },
    get videoHeight() {
      return state.videoHeight;
    },
    addEventListener(type: string, listener: Listener) {
      const set = listeners.get(type) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener(type: string, listener: Listener) {
      listeners.get(type)?.delete(listener);
    },
    pause() {
      calls.push("pause");
    },
    load() {
      calls.push("load");
    },
    remove() {
      calls.push("remove");
    },
    removeAttribute(name: string) {
      calls.push(`removeAttribute:${name}`);
    },
  };
  return { video: video as unknown as HTMLVideoElement, calls, listeners, dispatch };
}

function fakeCanvas(blob: Blob | null = new Blob(["png"], { type: "image/png" })) {
  const drawn: unknown[][] = [];
  const calls: string[] = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext(type: string) {
      calls.push(`getContext:${type}`);
      return { drawImage: (...args: unknown[]) => drawn.push(args) };
    },
    toBlob(callback: (value: Blob | null) => void, type: string) {
      calls.push(`toBlob:${type}`);
      queueMicrotask(() => callback(blob));
    },
  };
  return { canvas: canvas as unknown as HTMLCanvasElement, drawn, calls };
}

function flushMicrotasks() {
  return new Promise<void>((resolve) => setImmediate(resolve));
}

test("clamps frame time into the duration window", () => {
  assert.equal(clampNodeFlowFrameTime(3, 10), 3);
  assert.equal(clampNodeFlowFrameTime(-2, 10), 0);
  assert.equal(clampNodeFlowFrameTime(15, 10), 10);
  assert.equal(clampNodeFlowFrameTime(Number.NaN, 10), 0);
  assert.equal(clampNodeFlowFrameTime(2, Number.NaN), 0);
  assert.equal(clampNodeFlowFrameTime(2, 0), 0);
  assert.equal(clampNodeFlowFrameTime(2, -5), 0);
  assert.equal(clampNodeFlowFrameTime(0, 10), 0);
});

test("builds a deterministic PNG file name from time and timestamp", () => {
  assert.equal(
    createNodeFlowFrameFileName(1.234, 1_700_000_000_000),
    "frame-1.2-1700000000000.png",
  );
  assert.equal(createNodeFlowFrameFileName(2, 42), "frame-2.0-42.png");
  assert.equal(createNodeFlowFrameFileName(-1, 42), "frame-0.0-42.png");
  assert.equal(createNodeFlowFrameFileName(Number.NaN, 42), "frame-0.0-42.png");
  assert.equal(createNodeFlowFrameFileName(Infinity, 42), "frame-0.0-42.png");
  assert.match(createNodeFlowFrameFileName(3.5), /^frame-3\.5-\d+\.png$/);
});

test("captures a frame through video, canvas and PNG encoding", async () => {
  const h = fakeVideo({ duration: 4 });
  const c = fakeCanvas();
  const frame = await captureNodeFlowVideoFrame("https://cdn.example/video.mp4", 10, {
    createVideo: () => h.video,
    createCanvas: () => c.canvas,
  });
  assert.equal(frame.width, 640);
  assert.equal(frame.height, 360);
  assert.equal(frame.time, 4);
  assert.equal(frame.blob.type, "image/png");
  assert.equal(h.video.crossOrigin, "anonymous");
  assert.equal(h.video.muted, true);
  assert.equal(h.video.playsInline, true);
  assert.equal(h.video.preload, "auto");
  assert.equal(h.video.src, "https://cdn.example/video.mp4");
  assert.equal(c.canvas.width, 640);
  assert.equal(c.canvas.height, 360);
  assert.deepEqual(c.drawn, [[h.video, 0, 0, 640, 360]]);
  assert.ok(c.calls.includes("toBlob:image/png"));
  assert.deepEqual(h.calls, ["src", "pause", "removeAttribute:src", "load", "remove"]);
});

test("rejects when the media metadata cannot load", async () => {
  const h = fakeVideo({ metadata: "error" });
  const c = fakeCanvas();
  await assert.rejects(
    captureNodeFlowVideoFrame("https://cdn.example/broken.mp4", 1, {
      createVideo: () => h.video,
      createCanvas: () => c.canvas,
    }),
    /Frame capture failed/,
  );
  assert.deepEqual(h.calls, ["src", "pause", "removeAttribute:src", "load", "remove"]);
});

test("rejects when the media has no usable duration", async () => {
  const h = fakeVideo({ duration: Number.NaN });
  const c = fakeCanvas();
  await assert.rejects(
    captureNodeFlowVideoFrame("https://cdn.example/stream.mp4", 1, {
      createVideo: () => h.video,
      createCanvas: () => c.canvas,
    }),
    /Frame capture failed/,
  );
  assert.deepEqual(c.drawn, []);
});

test("rejects when the video has no intrinsic size", async () => {
  const h = fakeVideo({ videoWidth: 0, videoHeight: 0 });
  const c = fakeCanvas();
  await assert.rejects(
    captureNodeFlowVideoFrame("https://cdn.example/audio-only.mp4", 1, {
      createVideo: () => h.video,
      createCanvas: () => c.canvas,
    }),
    /Frame capture failed/,
  );
  assert.deepEqual(c.drawn, []);
});

test("rejects when PNG encoding returns no blob", async () => {
  const h = fakeVideo();
  const c = fakeCanvas(null);
  await assert.rejects(
    captureNodeFlowVideoFrame("https://cdn.example/video.mp4", 1, {
      createVideo: () => h.video,
      createCanvas: () => c.canvas,
    }),
    /Frame capture failed/,
  );
  assert.deepEqual(h.calls, ["src", "pause", "removeAttribute:src", "load", "remove"]);
});

test("rejects when the seeked event never arrives", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = fakeVideo({ seek: "never" });
  const c = fakeCanvas();
  const pending = captureNodeFlowVideoFrame("https://cdn.example/video.mp4", 1, {
    createVideo: () => h.video,
    createCanvas: () => c.canvas,
  });
  await flushMicrotasks();
  t.mock.timers.tick(8_000);
  await assert.rejects(pending, /Frame capture failed/);
  t.mock.timers.reset();
});

test("rejects when the seek itself errors", async () => {
  const h = fakeVideo({ seek: "error" });
  const c = fakeCanvas();
  await assert.rejects(
    captureNodeFlowVideoFrame("https://cdn.example/video.mp4", 1, {
      createVideo: () => h.video,
      createCanvas: () => c.canvas,
    }),
    /Frame capture failed/,
  );
});
