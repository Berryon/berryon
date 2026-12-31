import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { type AudioPeaks, measureAudioPeaks } from "./audio-peaks";
import {
  FADE_SECONDS,
  type LoadedShot,
  loadShotAudio,
  loadVoiceover,
  mixNodeFlowFilmAudio,
} from "./node-flow-film-export-audio";
import { filmCaptionAt, planFilmLive } from "./node-flow-film-live";
import { drawFilmLive, loadFilmAvatar } from "./node-flow-film-live-draw";
import {
  NODE_FLOW_FILM_DEFAULT_QUALITY,
  type NodeFlowFilmOutputSpec,
  type NodeFlowFilmQuality,
  resolveNodeFlowFilmAspectRatio,
  resolveNodeFlowFilmOutput,
  resolveNodeFlowFilmSourceOutput,
} from "./node-flow-film-quality";
import { getFilmMusicUrl } from "./node-flow-film-sound";
import { layoutNodeFlowSubtitle } from "./node-flow-film-subtitle";
import { getNodeFlowTimelineSubtitleCues, type NodeFlowTimelinePlan } from "./node-flow-timeline";

/**
 * WebCodecs renders fast-start H.264/AAC MP4 from muted playback, mixing audio offline
 * with RMS normalization and a soft limiter. MediaRecorder falls back to canvas and WebAudio
 * capture as WebM. Progress uses seconds. CDN wildcard CORS allows drawing clip frames.
 */

export interface NodeFlowFilmExportProgress {
  phase: "loading" | "rendering" | "done";
  completedSeconds: number;
  totalSeconds: number;
  shotIndex: number;
  shotCount: number;
}

export interface NodeFlowFilmExportOptions {
  signal?: AbortSignal;
  /**
   * Output resolution; overrides the plan's persisted `exportQuality`. When neither is set (a single
   * trimmed clip) the export keeps the source frame size.
   */
  quality?: NodeFlowFilmQuality;
}

export interface NodeFlowFilmExportResult {
  blob: Blob;
  mimeType: string;
  durationSeconds: number;
  width: number;
  height: number;
}

const OUTPUT_FPS = 30;
const MIN_SHOT_SECONDS = 0.2;
const MIME_CANDIDATES = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const AAC_CONFIG: AudioEncoderConfig = {
  codec: "mp4a.40.2",
  sampleRate: 48_000,
  numberOfChannels: 2,
  bitrate: 192_000,
};

// H.264 Table A-1: level byte, macroblocks per frame, and macroblocks per second.
const AVC_LEVELS = [
  ["1f", 3_600, 108_000],
  ["20", 5_120, 216_000],
  ["28", 8_192, 245_760],
  ["29", 8_192, 245_760],
  ["2a", 8_704, 522_240],
  ["32", 22_080, 589_824],
  ["33", 36_864, 983_040],
  ["34", 36_864, 2_073_600],
] as const;

// High → Main → Baseline: High compresses best at a given bitrate; Baseline is the last resort.
const AVC_PROFILES = ["6400", "4d00", "4200"] as const;

export async function findNodeFlowFilmAvcConfig(
  width: number,
  height: number,
  bitrate: number = resolveNodeFlowFilmOutput(NODE_FLOW_FILM_DEFAULT_QUALITY, "16:9").videoBitrate,
): Promise<VideoEncoderConfig | null> {
  const blockWidth = Math.ceil(width / 16);
  const blockHeight = Math.ceil(height / 16);
  const frameBlocks = blockWidth * blockHeight;
  const longestSide = Math.max(blockWidth, blockHeight);
  for (const [level, frameLimit, rateLimit] of AVC_LEVELS) {
    if (frameBlocks > frameLimit || frameBlocks * OUTPUT_FPS > rateLimit) continue;
    if (longestSide ** 2 > frameLimit * 8) continue;
    for (const profile of AVC_PROFILES) {
      const config: VideoEncoderConfig = {
        codec: `avc1.${profile}${level}`,
        width,
        height,
        bitrate,
        framerate: OUTPUT_FPS,
        avc: { format: "avc" },
      };
      if ((await VideoEncoder.isConfigSupported(config)).supported) return config;
    }
  }
  return null;
}

function hasFilmAudio(shots: LoadedShot[], audio: NodeFlowTimelinePlan["audio"]): boolean {
  return getFilmMusicUrl(audio) !== null || shots.some((shot) => shot.voiceover || shot.audio);
}

/**
 * Frame size for an export. With a resolution (timeline/playlist) the frame is exactly that
 * resolution in the film's dominant aspect ratio, whatever the clips' own sizes; without one (a
 * single trimmed clip) the first clip's own size is kept. Clips are `{ width, height, seconds }`
 * as decoded by the browser; unknown sizes are 0 and ignored.
 */
export function resolveNodeFlowFilmExportOutput(
  quality: NodeFlowFilmQuality | undefined,
  clips: readonly { width: number; height: number; seconds: number }[],
): NodeFlowFilmOutputSpec {
  if (quality) return resolveNodeFlowFilmOutput(quality, resolveNodeFlowFilmAspectRatio(clips));
  const first = clips[0];
  return resolveNodeFlowFilmSourceOutput(first?.width ?? 0, first?.height ?? 0);
}

function loadedClipSizes(loaded: readonly LoadedShot[]) {
  return loaded.map((shot) => ({
    width: shot.video.videoWidth,
    height: shot.video.videoHeight,
    seconds: shot.trim.duration,
  }));
}

/** Clamp a timeline shot's trims to what the downloaded clip actually contains. */
export function resolveNodeFlowFilmTrim(
  trimStart: number,
  trimEnd: number,
  videoDuration: number,
): { start: number; end: number; duration: number } {
  const duration = Number.isFinite(videoDuration) && videoDuration > 0 ? videoDuration : 0;
  const safeStart = Math.max(0, Math.min(Number.isFinite(trimStart) ? trimStart : 0, duration));
  const requestedEnd = Number.isFinite(trimEnd) && trimEnd > 0 ? trimEnd : duration;
  const safeEnd = Math.max(safeStart + MIN_SHOT_SECONDS, Math.min(requestedEnd, duration));
  return { start: safeStart, end: safeEnd, duration: Math.max(0, safeEnd - safeStart) };
}

/** Total seconds a plan will render, using the plan's own trim duration (pre metadata clamp). */
export function getNodeFlowFilmPlanSeconds(plan: NodeFlowTimelinePlan): number {
  return plan.shots.reduce((total, shot) => total + Math.max(0, shot.trimEnd - shot.trimStart), 0);
}

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "video/webm";
  for (const candidate of MIME_CANDIDATES) {
    if (
      typeof MediaRecorder.isTypeSupported === "function" &&
      MediaRecorder.isTypeSupported(candidate)
    ) {
      return candidate;
    }
  }
  return "video/webm";
}

function extensionFor(mimeType: string): string {
  return mimeType.includes("mp4") ? "mp4" : "webm";
}

export function getNodeFlowFilmFileName(plan: NodeFlowTimelinePlan, mimeType: string): string {
  const total = Math.round(getNodeFlowFilmPlanSeconds(plan));
  return `berryon-film-${total}s.${extensionFor(mimeType)}`;
}

function waitForEvent(
  target: EventTarget,
  event: string,
  errorEvent?: string,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      cleanup();
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", abort, { once: true });
    const cleanup = () => {
      signal?.removeEventListener("abort", abort);
      target.removeEventListener(event, onSuccess);
      if (errorEvent) target.removeEventListener(errorEvent, onError);
    };
    const onSuccess = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Could not load the video source"));
    };
    target.addEventListener(event, onSuccess, { once: true });
    if (errorEvent) target.addEventListener(errorEvent, onError, { once: true });
  });
}

type RegisterCleanup = (release: () => void) => void;

async function runExport(
  signal: AbortSignal | undefined,
  work: (defer: RegisterCleanup) => Promise<NodeFlowFilmExportResult>,
) {
  signal?.throwIfAborted();
  const cleanups: Array<() => void> = [];
  const release = () => {
    for (const cleanup of cleanups.splice(0).reverse()) cleanup();
  };
  signal?.addEventListener("abort", release, { once: true });
  try {
    return await work((cleanup) => {
      if (signal?.aborted) cleanup();
      else cleanups.push(cleanup);
    });
  } catch (error) {
    signal?.throwIfAborted();
    throw error;
  } finally {
    signal?.removeEventListener("abort", release);
    release();
  }
}

async function loadVideo(url: string, defer: RegisterCleanup, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.preload = "auto";
  video.playsInline = true;
  defer(() => {
    video.pause();
    video.removeAttribute("src");
    video.load();
  });
  video.src = url;
  if (video.readyState < 1) await waitForEvent(video, "loadedmetadata", "error", signal);
  return video;
}

async function delay(ms: number, signal?: AbortSignal) {
  signal?.throwIfAborted();
  await new Promise<void>((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    signal?.addEventListener("abort", cancel, { once: true });
  });
  signal?.throwIfAborted();
}

async function playClip(video: HTMLVideoElement, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal?.addEventListener("abort", stop, { once: true });
  try {
    await Promise.race([
      waitForEvent(video, "seeked", "error", controller.signal).catch(() => undefined),
      delay(2500, controller.signal),
    ]);
    signal?.throwIfAborted();
    await Promise.race([video.play().catch(() => undefined), delay(2500, controller.signal)]);
    signal?.throwIfAborted();
  } finally {
    signal?.removeEventListener("abort", stop);
    stop();
  }
}

function drawCover(
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  width: number,
  height: number,
): void {
  if (video.readyState < 2) return;
  const sourceWidth = video.videoWidth || width;
  const sourceHeight = video.videoHeight || height;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  context.drawImage(
    video,
    (width - drawWidth) / 2,
    (height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
}

type LiveLayer = (
  context: CanvasRenderingContext2D,
  seconds: number,
  width: number,
  height: number,
) => void;

async function loadLiveLayer(
  plan: NodeFlowTimelinePlan,
  shots: NodeFlowTimelinePlan["shots"],
  loaded: readonly LoadedShot[],
  signal?: AbortSignal,
): Promise<LiveLayer | null> {
  if (!plan.live?.enabled) return null;
  const peaks = new Map<string, AudioPeaks>();
  const rendered = shots.map((shot, index) => {
    const { trim, video } = loaded[index]!;
    const { start, end, duration } = trim;
    return { ...shot, trimStart: start, trimEnd: end, duration, sourceDuration: video.duration };
  });
  for (const [index, shot] of rendered.entries()) {
    const sound = loaded[index]?.audio;
    if (sound && shot.mediaUrl && shot.lines?.length)
      peaks.set(shot.mediaUrl, await measureAudioPeaks(sound.getChannelData(0), sound.duration));
    signal?.throwIfAborted();
  }
  const track = planFilmLive({ ...plan, shots: rendered }, peaks);
  if (!track) return null;
  const avatar = await Promise.race([
    loadFilmAvatar(track.avatarUrl),
    delay(AVATAR_WAIT_MS, signal).then(() => null),
  ]);
  return (context, seconds, width, height) => {
    drawFilmLive(context, track, seconds, width, height, avatar);
    const caption = filmCaptionAt(track, seconds);
    if (caption)
      drawNodeFlowFilmSubtitle(context, caption.text, width, height, true, caption.translation);
  };
}

const AVATAR_WAIT_MS = 8_000;
const LIVE_SUBTITLE_BOTTOM = 0.37;
const SUBTITLE_BOTTOM = 0.075;
const TRANSLATION_SCALE = 0.58;
const SUBTITLE_FONT_FAMILY = '"PingFang SC", "Songti SC", "Noto Sans SC", sans-serif';

export function drawNodeFlowFilmSubtitle(
  context: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
  aboveComments = false,
  translation = "",
): void {
  context.save();
  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  context.lineJoin = "round";
  context.strokeStyle = "rgba(0, 0, 0, 0.86)";
  context.fillStyle = "rgba(255, 255, 255, 0.97)";
  const baseSize = Math.max(18, Math.round(height * 0.046));
  const margin = aboveComments ? LIVE_SUBTITLE_BOTTOM : SUBTITLE_BOTTOM;
  let bottom = height - Math.round(height * margin);
  const rows = [
    { text: translation, size: Math.max(14, Math.round(baseSize * TRANSLATION_SCALE)) },
    { text, size: baseSize },
  ];
  for (const row of rows) {
    const { fontSize, lines } = layoutNodeFlowSubtitle(row.text, width, row.size, (value, size) => {
      context.font = `600 ${size}px ${SUBTITLE_FONT_FAMILY}`;
      return context.measureText(value).width;
    });
    if (!lines.length) continue;
    context.font = `600 ${fontSize}px ${SUBTITLE_FONT_FAMILY}`;
    context.lineWidth = Math.max(2, Math.round(fontSize / 8));
    for (const line of [...lines].reverse()) {
      context.strokeText(line, width / 2, bottom);
      context.fillText(line, width / 2, bottom);
      bottom -= Math.round(fontSize * 1.35);
    }
  }
  context.restore();
}

/** Realtime MediaRecorder fallback used when WebCodecs H.264/AAC is unavailable. */
export async function exportNodeFlowTimelineFilmWebm(
  plan: NodeFlowTimelinePlan,
  onProgress?: (progress: NodeFlowFilmExportProgress) => void,
  options: NodeFlowFilmExportOptions = {},
): Promise<NodeFlowFilmExportResult> {
  return runExport(options.signal, (defer) => renderWebm(plan, onProgress, options, defer));
}
async function renderWebm(
  plan: NodeFlowTimelinePlan,
  onProgress: ((progress: NodeFlowFilmExportProgress) => void) | undefined,
  options: NodeFlowFilmExportOptions,
  defer: RegisterCleanup,
) {
  const { signal } = options;
  const shots = plan.shots.filter(
    (shot) => Boolean(shot.mediaUrl) && shot.trimEnd > shot.trimStart,
  );
  if (shots.length === 0)
    throw new Error("timeline export needs at least one generated video shot");
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined") {
    throw new Error("this browser does not support client-side video export");
  }
  const totalSeconds = shots.reduce(
    (total, shot) => total + Math.max(0, shot.trimEnd - shot.trimStart),
    0,
  );
  const emit = (progress: NodeFlowFilmExportProgress) => onProgress?.(progress);

  // Create and resume the audio context synchronously inside the click gesture; if this waited until
  // after the clip loads, Chrome would see no user activation and leave the context suspended.
  const AudioContextClass =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) throw new Error("this browser does not support audio mixing");
  const audioContext = new AudioContextClass();
  defer(() => {
    void audioContext.close();
  });
  await Promise.race([
    audioContext.resume().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);

  // Phase 1: load every clip's video metadata and decoded audio before recording starts.
  const loaded: LoadedShot[] = [];
  for (const [index, shot] of shots.entries()) {
    emit({
      phase: "loading",
      completedSeconds: 0,
      totalSeconds,
      shotIndex: index + 1,
      shotCount: shots.length,
    });
    const video = await loadVideo(shot.mediaUrl!, defer, signal);
    const trim = resolveNodeFlowFilmTrim(shot.trimStart, shot.trimEnd, video.duration);
    const audio = await loadShotAudio(shot.mediaUrl!, signal);
    const voiceover = await loadVoiceover(shot.voiceoverUrl, signal);
    signal?.throwIfAborted();
    video.pause();
    const narration = plan.captions === false ? "" : shot.narration;
    loaded.push({ video, audio, trim, narration, voiceover });
  }
  const drawLive = await loadLiveLayer(plan, shots, loaded, signal);
  signal?.throwIfAborted();
  const output = resolveNodeFlowFilmExportOutput(
    options.quality ?? plan.exportQuality,
    loadedClipSizes(loaded),
  );
  const { width, height } = output;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("could not create the export canvas");
  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);

  const audioDestination = audioContext.createMediaStreamDestination();
  defer(() =>
    audioDestination.stream.getTracks().forEach((track) => {
      track.stop();
    }),
  );
  const renderStart = audioContext.currentTime + 0.25;

  // Phase 2: mix shot ambience + music once, then play it on the recording timeline.
  if (hasFilmAudio(loaded, plan.audio)) {
    const mixed = await mixNodeFlowFilmAudio(
      loaded,
      totalSeconds,
      plan.transition,
      plan.audio,
      getNodeFlowTimelineSubtitleCues(plan),
      signal,
    );
    const mixedSource = audioContext.createBufferSource();
    mixedSource.buffer = mixed;
    mixedSource.connect(audioDestination);
    mixedSource.start(renderStart);
  }

  signal?.throwIfAborted();
  const canvasStream = canvas.captureStream(OUTPUT_FPS);
  defer(() =>
    canvasStream.getTracks().forEach((track) => {
      track.stop();
    }),
  );
  const stream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioDestination.stream.getAudioTracks(),
  ]);
  const mimeType = pickMimeType();
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: output.videoBitrate,
  });
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  defer(() => {
    if (recorder.state !== "inactive") recorder.stop();
  });
  recorder.start(500);
  await delay(Math.max(0, (renderStart - audioContext.currentTime) * 1000), signal);

  // Phase 3: play each muted clip (autoplay-safe; audio is already scheduled) into the canvas.
  let elapsedTotal = 0;
  for (const [index, shot] of loaded.entries()) {
    emit({
      phase: "rendering",
      completedSeconds: elapsedTotal,
      totalSeconds,
      shotIndex: index + 1,
      shotCount: loaded.length,
    });
    const video = shot.video;
    // Force the clip to fetch frame data: metadata alone leaves readyState 1, and seeking to 0 is
    // a no-op, so nudge currentTime before waiting for the seek. Playback is best-effort; the
    // render loop is wall-clock driven, so a blocked play() still yields a (static) shot frame.
    const nudge = shot.trim.start === 0 ? 0.001 : shot.trim.start;
    video.currentTime = Math.min(nudge, Math.max(0, video.duration - 0.01));
    await playClip(video, signal);

    const shotStartedAt = performance.now();
    const shotDurationMs = shot.trim.duration * 1000;
    await delay(0, signal);
    while (true) {
      const elapsed = performance.now() - shotStartedAt;
      const shotProgress = Math.min(1, elapsed / shotDurationMs);
      drawCover(context, video, width, height);
      drawLive?.(context, elapsedTotal + shotProgress * shot.trim.duration, width, height);
      drawNodeFlowFilmSubtitle(context, shot.narration, width, height, !!drawLive);
      if (plan.transition === "fade") {
        const fadeIn = Math.max(0, 1 - elapsed / (FADE_SECONDS * 1000));
        const fadeOut = Math.max(0, 1 - (shotDurationMs - elapsed) / (FADE_SECONDS * 1000));
        const blackAlpha = Math.max(fadeIn, fadeOut);
        if (blackAlpha > 0) {
          context.fillStyle = `rgba(0,0,0,${blackAlpha})`;
          context.fillRect(0, 0, width, height);
        }
      }
      emit({
        phase: "rendering",
        completedSeconds: Math.min(totalSeconds, elapsedTotal + shotProgress * shot.trim.duration),
        totalSeconds,
        shotIndex: index + 1,
        shotCount: loaded.length,
      });
      if (elapsed >= shotDurationMs || video.ended) {
        video.pause();
        break;
      }
      // Use a timer rather than rAF: canvas capture must keep producing frames even when the
      // browser throttles animation frames for an occluded/background window.
      await delay(16, signal);
    }
    elapsedTotal += shot.trim.duration;
  }
  const remainingMs = renderStart + totalSeconds - audioContext.currentTime;
  if (remainingMs > 0) await delay(remainingMs * 1000, signal);
  recorder.stop();
  await stopped;
  signal?.throwIfAborted();
  const blob = new Blob(chunks, { type: mimeType });
  emit({
    phase: "done",
    completedSeconds: totalSeconds,
    totalSeconds,
    shotIndex: shots.length,
    shotCount: shots.length,
  });
  return {
    blob,
    mimeType,
    durationSeconds: totalSeconds,
    width,
    height,
  };
}

export function canExportNodeFlowFilmMp4(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof VideoEncoder !== "undefined" &&
    typeof AudioEncoder !== "undefined" &&
    typeof VideoFrame !== "undefined" &&
    typeof AudioData !== "undefined" &&
    typeof OfflineAudioContext !== "undefined"
  );
}

/**
 * Deterministic MP4 export: WebCodecs encodes H.264 video and AAC audio, mp4-muxer writes a single
 * fast-start MP4. Video frames are sampled from realtime muted playback (timer-driven so occluded
 * windows still progress) but stamped at exact 1/30s intervals, so output timing is independent of
 * browser throttling.
 */
async function exportNodeFlowTimelineFilmMp4(
  plan: NodeFlowTimelinePlan,
  onProgress?: (progress: NodeFlowFilmExportProgress) => void,
  options: NodeFlowFilmExportOptions = {},
): Promise<NodeFlowFilmExportResult> {
  return runExport(options.signal, (defer) => renderMp4(plan, onProgress, options, defer));
}
async function renderMp4(
  plan: NodeFlowTimelinePlan,
  onProgress: ((progress: NodeFlowFilmExportProgress) => void) | undefined,
  options: NodeFlowFilmExportOptions,
  defer: RegisterCleanup,
) {
  const { signal } = options;
  const shots = plan.shots.filter(
    (shot) => Boolean(shot.mediaUrl) && shot.trimEnd > shot.trimStart,
  );
  if (shots.length === 0)
    throw new Error("timeline export needs at least one generated video shot");
  const planSeconds = shots.reduce(
    (total, shot) => total + Math.max(0, shot.trimEnd - shot.trimStart),
    0,
  );
  const emit = (progress: NodeFlowFilmExportProgress) => onProgress?.(progress);
  emit({
    phase: "loading",
    completedSeconds: 0,
    totalSeconds: planSeconds,
    shotIndex: 0,
    shotCount: shots.length,
  });

  const loaded: LoadedShot[] = [];
  for (const [index, shot] of shots.entries()) {
    emit({
      phase: "loading",
      completedSeconds: 0,
      totalSeconds: planSeconds,
      shotIndex: index + 1,
      shotCount: shots.length,
    });
    const video = await loadVideo(shot.mediaUrl!, defer, signal);
    const trim = resolveNodeFlowFilmTrim(shot.trimStart, shot.trimEnd, video.duration);
    const audio = await loadShotAudio(shot.mediaUrl!, signal);
    const voiceover = await loadVoiceover(shot.voiceoverUrl, signal);
    signal?.throwIfAborted();
    video.pause();
    const narration = plan.captions === false ? "" : shot.narration;
    loaded.push({ video, audio, trim, narration, voiceover });
  }
  const drawLive = await loadLiveLayer(plan, shots, loaded, signal);
  signal?.throwIfAborted();
  const output = resolveNodeFlowFilmExportOutput(
    options.quality ?? plan.exportQuality,
    loadedClipSizes(loaded),
  );
  const { width, height } = output;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("could not create the export canvas");
  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);
  // Clamp-based total: a trimmed out-point may exceed the real clip by up to 0.5s in the UI.
  const totalSeconds = loaded.reduce((total, shot) => total + shot.trim.duration, 0);
  const hasAudio = hasFilmAudio(loaded, plan.audio);
  emit({
    phase: "loading",
    completedSeconds: 0,
    totalSeconds,
    shotIndex: shots.length,
    shotCount: shots.length,
  });

  const videoConfig = await findNodeFlowFilmAvcConfig(width, height, output.videoBitrate);
  if (!videoConfig || (hasAudio && !(await AudioEncoder.isConfigSupported(AAC_CONFIG)).supported)) {
    throw new DOMException("This browser cannot encode the film as MP4", "NotSupportedError");
  }

  signal?.throwIfAborted();
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: "avc", width, height, frameRate: OUTPUT_FPS },
    ...(hasAudio
      ? { audio: { codec: "aac" as const, numberOfChannels: 2, sampleRate: 48_000 } }
      : {}),
    fastStart: "in-memory",
  });
  let encoderError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (error) => {
      encoderError = error instanceof Error ? error : new Error(String(error));
    },
  });
  defer(() => {
    if (videoEncoder.state !== "closed") videoEncoder.close();
  });
  videoEncoder.configure(videoConfig);
  // Encode audio first: a faster-than-realtime track that needs no rendering loop.
  if (hasAudio) {
    const mixed = await mixNodeFlowFilmAudio(
      loaded,
      totalSeconds,
      plan.transition,
      plan.audio,
      getNodeFlowTimelineSubtitleCues(plan),
      signal,
    );
    signal?.throwIfAborted();
    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (error) => {
        encoderError = error instanceof Error ? error : new Error(String(error));
      },
    });
    defer(() => {
      if (audioEncoder.state !== "closed") audioEncoder.close();
    });
    audioEncoder.configure(AAC_CONFIG);
    const framesPerChunk = 1024;
    for (let start = 0; start < mixed.length; start += framesPerChunk) {
      if (signal && start > 0 && start % (framesPerChunk * 128) === 0) await delay(0, signal);
      signal?.throwIfAborted();
      if (encoderError) throw encoderError;
      const frames = Math.min(framesPerChunk, mixed.length - start);
      const planar = new Float32Array(frames * 2);
      planar.set(mixed.getChannelData(0).subarray(start, start + frames), 0);
      planar.set(mixed.getChannelData(1).subarray(start, start + frames), frames);
      const audioData = new AudioData({
        format: "f32-planar",
        sampleRate: 48_000,
        numberOfFrames: frames,
        numberOfChannels: 2,
        timestamp: Math.round((start / 48_000) * 1_000_000),
        data: planar,
      });
      try {
        audioEncoder.encode(audioData);
      } finally {
        audioData.close();
      }
    }
    await audioEncoder.flush();
    signal?.throwIfAborted();
    audioEncoder.close();
  }

  let frameIndex = 0;
  let renderedSeconds = 0;
  const totalFrames = Math.round(totalSeconds * OUTPUT_FPS);
  for (const [index, shot] of loaded.entries()) {
    const video = shot.video;
    video.muted = true;
    const nudge = shot.trim.start === 0 ? 0.001 : shot.trim.start;
    video.currentTime = Math.min(nudge, Math.max(0, video.duration - 0.01));
    await playClip(video, signal);

    const shotFrames = Math.max(1, Math.round(shot.trim.duration * OUTPUT_FPS));
    const shotStartedAt = performance.now();
    let encodedFrames = 0;
    while (encodedFrames < shotFrames) {
      await delay(4, signal);
      if (encoderError) throw encoderError;
      drawCover(context, video, width, height);
      const elapsed = performance.now() - shotStartedAt;
      const played = Math.min(shot.trim.duration, elapsed / 1000);
      drawLive?.(context, renderedSeconds + played, width, height);
      drawNodeFlowFilmSubtitle(context, shot.narration, width, height, !!drawLive);
      if (plan.transition === "fade") {
        const fadeIn = Math.max(0, 1 - elapsed / (FADE_SECONDS * 1000));
        const fadeOut = Math.max(
          0,
          1 - (shot.trim.duration * 1000 - elapsed) / (FADE_SECONDS * 1000),
        );
        const blackAlpha = Math.max(fadeIn, fadeOut);
        if (blackAlpha > 0) {
          context.fillStyle = `rgba(0,0,0,${blackAlpha})`;
          context.fillRect(0, 0, width, height);
        }
      }
      const dueFrames = Math.min(shotFrames, Math.floor((elapsed / 1000) * OUTPUT_FPS) + 1);
      while (encodedFrames < dueFrames) {
        signal?.throwIfAborted();
        const frame = new VideoFrame(canvas, {
          timestamp: Math.round((frameIndex / OUTPUT_FPS) * 1_000_000),
          duration: Math.round(1_000_000 / OUTPUT_FPS),
        });
        try {
          videoEncoder.encode(frame, { keyFrame: frameIndex % (OUTPUT_FPS * 2) === 0 });
        } finally {
          frame.close();
        }
        encodedFrames += 1;
        frameIndex += 1;
      }
      emit({
        phase: "rendering",
        completedSeconds: Math.min(totalSeconds, frameIndex / OUTPUT_FPS),
        totalSeconds,
        shotIndex: index + 1,
        shotCount: loaded.length,
      });
    }
    signal?.throwIfAborted();
    if (encoderError) throw encoderError;
    video.pause();
    renderedSeconds += shot.trim.duration;
  }
  while (frameIndex < totalFrames) {
    signal?.throwIfAborted();
    const frame = new VideoFrame(canvas, {
      timestamp: Math.round((frameIndex / OUTPUT_FPS) * 1_000_000),
      duration: Math.round(1_000_000 / OUTPUT_FPS),
    });
    try {
      videoEncoder.encode(frame, { keyFrame: false });
    } finally {
      frame.close();
    }
    frameIndex += 1;
  }
  await videoEncoder.flush();
  signal?.throwIfAborted();
  if (encoderError) throw encoderError;
  videoEncoder.close();
  muxer.finalize();
  const blob = new Blob([target.buffer], { type: "video/mp4" });
  emit({
    phase: "done",
    completedSeconds: totalSeconds,
    totalSeconds,
    shotIndex: shots.length,
    shotCount: shots.length,
  });
  return { blob, mimeType: "video/mp4", durationSeconds: totalSeconds, width, height };
}

/** Export the timeline to a single file: MP4 via WebCodecs when available, WebM fallback otherwise. */
export async function exportNodeFlowTimelineFilm(
  plan: NodeFlowTimelinePlan,
  onProgress?: (progress: NodeFlowFilmExportProgress) => void,
  options: NodeFlowFilmExportOptions = {},
): Promise<NodeFlowFilmExportResult> {
  if (canExportNodeFlowFilmMp4()) {
    try {
      return await exportNodeFlowTimelineFilmMp4(plan, onProgress, options);
    } catch (error) {
      options.signal?.throwIfAborted();
      // A codec/config failure should degrade to MediaRecorder instead of failing the export.
      if (!(error instanceof Error) || error.name !== "NotSupportedError") throw error;
    }
  }
  return exportNodeFlowTimelineFilmWebm(plan, onProgress, options);
}
