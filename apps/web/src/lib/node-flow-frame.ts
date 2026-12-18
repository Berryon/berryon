/**
 * Local current-frame capture for /flows video nodes (matrix VI15 subset).
 *
 * Everything runs in the browser: a detached video element seeks to the requested frame, the frame
 * is drawn into a detached canvas and encoded as a PNG blob. Nothing is uploaded, no generation
 * task is submitted and the canvas document is never touched.
 */

export interface NodeFlowVideoFrame {
  blob: Blob;
  width: number;
  height: number;
  time: number;
}

export interface NodeFlowFrameCaptureDeps {
  createVideo: () => HTMLVideoElement;
  createCanvas: () => HTMLCanvasElement;
}

const FRAME_CAPTURE_TIMEOUT_MS = 8_000;
const FRAME_CAPTURE_ERROR = "Frame capture failed";

/** Returns a finite frame time inside [0, duration]; unusable durations collapse to zero. */
export function clampNodeFlowFrameTime(time: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  if (!Number.isFinite(time) || time <= 0) return 0;
  return Math.min(time, duration);
}

/** Deterministic PNG file name for a captured frame: `frame-<seconds>-<timestamp>.png`. */
export function createNodeFlowFrameFileName(time: number, now = Date.now()): string {
  const seconds = Number.isFinite(time) && time > 0 ? time : 0;
  const stamp = Number.isFinite(now) ? Math.trunc(now) : Date.now();
  return `frame-${seconds.toFixed(1)}-${stamp}.png`;
}

function captureError(): Error {
  return new Error(FRAME_CAPTURE_ERROR);
}

/** Waits for one media event; a media error or the 8s watchdog rejects with the capture error. */
function waitForVideoEvent(
  video: HTMLVideoElement,
  event: "loadedmetadata" | "seeked",
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener(event, onEvent);
      video.removeEventListener("error", onError);
    };
    const onEvent = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(captureError());
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(captureError());
    }, FRAME_CAPTURE_TIMEOUT_MS);
    video.addEventListener(event, onEvent);
    video.addEventListener("error", onError);
  });
}

export async function readNodeFlowVideoDuration(
  url: string,
  createVideo = () => document.createElement("video"),
): Promise<number | undefined> {
  const video = createVideo();
  video.preload = "metadata";
  try {
    const metadata = waitForVideoEvent(video, "loadedmetadata");
    video.src = url;
    await metadata;
    return Number.isFinite(video.duration) && video.duration > 0 ? video.duration : undefined;
  } finally {
    video.removeAttribute("src");
    video.load();
    video.remove();
  }
}

/** Seeks the detached video and resolves once the frame is ready. */
function seekVideoFrame(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(captureError());
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(captureError());
    }, FRAME_CAPTURE_TIMEOUT_MS);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    video.currentTime = time;
    // Some browsers do not fire `seeked` when the target equals the current frame time.
    if (!video.seeking) {
      cleanup();
      resolve();
    }
  });
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(captureError());
    }, "image/png");
  });
}

/** Captures one frame of `url`; throws `Frame capture failed` for any media/encoding failure. */
export async function captureNodeFlowVideoFrame(
  url: string,
  time: number,
  deps: Partial<NodeFlowFrameCaptureDeps> = {},
): Promise<NodeFlowVideoFrame> {
  const createVideo = deps.createVideo ?? (() => document.createElement("video"));
  const createCanvas = deps.createCanvas ?? (() => document.createElement("canvas"));
  const video = createVideo();
  const canvas = createCanvas();
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    const metadata = waitForVideoEvent(video, "loadedmetadata");
    video.src = url;
    await metadata;

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    if (duration <= 0) throw captureError();
    const frameTime = clampNodeFlowFrameTime(time, duration);
    await seekVideoFrame(video, frameTime);

    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!(width > 0) || !(height > 0)) throw captureError();
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw captureError();
    context.drawImage(video, 0, 0, width, height);
    const blob = await canvasToPngBlob(canvas);
    return { blob, width, height, time: frameTime };
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
  }
}
