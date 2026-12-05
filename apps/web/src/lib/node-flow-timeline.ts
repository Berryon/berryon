import {
  NODE_FLOW_MUSIC_TRACKS,
  NODE_FLOW_SHOT_SIZES,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  type NodeFlowTimeline,
  type NodeFlowTimelineAudio,
  type NodeFlowTimelineShot,
} from "@repo/shared";
import { getNodeFlowRun } from "./node-flow";
import { getNodeFlowRunLifecycle, type NodeFlowRunLifecycleKind } from "./node-flow-run-lifecycle";

/**
 * P0 product timeline for /flows: one deterministic shot list derived from the canvas document.
 *
 * The persisted `timeline` field wins for shot order, per-shot trim windows, storyboard metadata
 * (shot size/dialogue), narration text, per-shot voiceover audio and soundtrack settings; video
 * nodes the user never arranged append in canvas reading order. Everything here is pure (no DOM,
 * no network): the export engine loads the real clips/audio, clamps trims to the decoded duration,
 * mixes the music track (bundled or a custom URL) and renders frames, while subtitle cues/SRT,
 * voiceover windows and the CSV/film-template import-export live in sibling pure modules.
 */

/** Fallback shot length when neither a frozen run nor the video draft records a duration. */
export const NODE_FLOW_TIMELINE_DEFAULT_DURATION = 5;
const MIN_SHOT_DURATION = 0.2;
/** The editor may trim past the declared duration; the export engine clamps to the real clip. */
const TRIM_END_TOLERANCE = 0.5;
/** Matches the shared schema cap so plan-derived write-backs always stay schema-valid. */
const NARRATION_MAX_LENGTH = 300;
const MEDIA_URL_MAX_LENGTH = 2048;
const MEDIA_NAME_MAX_LENGTH = 120;
const DIALOGUE_MAX_LENGTH = 500;
/** Subtitle windows sit slightly inside the shot and never collapse below this length. */
const SUBTITLE_LEAD_IN_SECONDS = 0.2;
const SUBTITLE_TAIL_SECONDS = 0.15;
const SUBTITLE_MIN_SECONDS = 0.3;

export type NodeFlowTimelineTransition = "cut" | "fade";

export type NodeFlowMusicTrack = (typeof NODE_FLOW_MUSIC_TRACKS)[number];

export type NodeFlowShotSize = (typeof NODE_FLOW_SHOT_SIZES)[number];

/** Prefer the uploaded file name, otherwise the last readable URL segment. */
export function audioDisplayName(url: string, name?: string | null): string {
  if (name) return name;
  const clean = url.split(/[?#]/)[0] ?? url;
  const segment = clean.split("/").filter(Boolean).pop();
  return segment || url;
}

/** Effective soundtrack settings for the whole film. */
export interface NodeFlowTimelineAudioPlan {
  musicTrack: NodeFlowMusicTrack;
  musicVolume: number;
  shotAudioVolume: number;
  duckMusic: boolean;
  /** Custom uploaded music URL; null keeps the bundled loop (or silence when track is none). */
  musicUrl: string | null;
  musicName: string | null;
}

export const NODE_FLOW_MUSIC_DEFAULTS = {
  musicTrack: "none",
  musicVolume: 0.35,
  shotAudioVolume: 1,
  duckMusic: true,
  musicUrl: null,
  musicName: null,
} satisfies NodeFlowTimelineAudioPlan;

/** Client-relative URLs for the bundled, royalty-free music loops. */
export const NODE_FLOW_MUSIC_TRACK_URLS: Record<Exclude<NodeFlowMusicTrack, "none">, string> = {
  "rain-ambient": "/audio/rain-ambient.mp3",
  "soft-pulse": "/audio/soft-pulse.mp3",
  "night-air": "/audio/night-air.mp3",
};

const MUSIC_TRACK_SET: ReadonlySet<string> = new Set(NODE_FLOW_MUSIC_TRACKS);
const SHOT_SIZE_SET: ReadonlySet<string> = new Set(NODE_FLOW_SHOT_SIZES);

export interface NodeFlowTimelineShotPlan {
  nodeId: string;
  title: string;
  mediaUrl: string | null;
  sourceDuration: number;
  trimStart: number;
  trimEnd: number;
  duration: number;
  status: NodeFlowRunLifecycleKind | "idle";
  /** Subtitles/burn-in text; "" when the shot has no narration. */
  narration: string;
  /** Uploaded voiceover audio for this shot; null when the shot has none. */
  voiceoverUrl: string | null;
  voiceoverName: string | null;
  /** Editable storyboard framing; null when the user has not chosen a size. */
  shotSize: NodeFlowShotSize | null;
  /** Spoken dialogue for the storyboard (distinct from subtitle narration); "" when empty. */
  dialogue: string;
}

export interface NodeFlowTimelinePlan {
  shots: NodeFlowTimelineShotPlan[];
  transition: NodeFlowTimelineTransition;
  totalSeconds: number;
  audio: NodeFlowTimelineAudioPlan;
}

export interface NodeFlowTimelineSubtitleCue {
  /** 0-based index in `plan.shots` (the shot this subtitle belongs to). */
  shotIndex: number;
  startSeconds: number;
  endSeconds: number;
  text: string;
}

/** Canvas reading order: top-to-bottom, then left-to-right, then stable by id. */
function compareReadingOrder(a: NodeFlowNode, b: NodeFlowNode): number {
  if (a.position.y !== b.position.y) return a.position.y - b.position.y;
  if (a.position.x !== b.position.x) return a.position.x - b.position.x;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

function latestVideoResultUrl(run: NodeFlowRunRecord | null): string | null {
  if (!run) return null;
  for (let index = run.results.length - 1; index >= 0; index -= 1) {
    const result = run.results[index];
    if (result?.mediaType === "video") return result.url;
  }
  return null;
}

function isPositiveFinite(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value > 0;
}

/** Frozen run duration first (what actually produced the clip), then the editable draft. */
function sourceDurationForNode(document: NodeFlowDocument, node: NodeFlowNode): number {
  if (Number.isFinite(node.media?.duration) && (node.media?.duration ?? 0) > 0) {
    return node.media?.duration as number;
  }
  const run = getNodeFlowRun(document, node.id);
  const frozen = run?.request.kind === "video" ? run.request.input.duration : undefined;
  if (isPositiveFinite(frozen)) return frozen;
  const draft = node.draft.video?.duration;
  if (isPositiveFinite(draft)) return draft;
  return NODE_FLOW_TIMELINE_DEFAULT_DURATION;
}

function persistedOverrides(
  document: NodeFlowDocument,
  nodeId: string,
  sourceDuration: number,
): {
  trimStart: number;
  trimEnd: number;
  narration: string;
  voiceoverUrl: string | null;
  voiceoverName: string | null;
  shotSize: NodeFlowShotSize | null;
  dialogue: string;
} {
  const persisted = document.timeline?.shots.find((shot) => shot.nodeId === nodeId);
  const start = persisted?.trimStart;
  const end = persisted?.trimEnd;
  return {
    trimStart: start !== undefined && Number.isFinite(start) ? Math.max(0, start) : 0,
    trimEnd: isPositiveFinite(end) ? end : sourceDuration,
    narration: normalizeNarration(persisted?.narration),
    voiceoverUrl: normalizeMediaUrl(persisted?.voiceoverUrl),
    voiceoverName: normalizeMediaName(persisted?.voiceoverName),
    shotSize: normalizeShotSize(persisted?.shotSize),
    dialogue: normalizeDialogue(persisted?.dialogue),
  };
}

/** Trim, cap and type-guard narration text so persisted documents always fit the schema. */
function normalizeNarration(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, NARRATION_MAX_LENGTH) : "";
}

function isShotSize(value: unknown): value is NodeFlowShotSize {
  return typeof value === "string" && SHOT_SIZE_SET.has(value);
}

/** Valid persisted shot size, or null when absent/invalid. */
function normalizeShotSize(value: unknown): NodeFlowShotSize | null {
  return isShotSize(value) ? value : null;
}

/** Trim, cap and type-guard dialogue text so persisted documents always fit the schema. */
function normalizeDialogue(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, DIALOGUE_MAX_LENGTH) : "";
}

/** undefined keeps the current size; null clears it; an invalid value keeps the current size. */
function resolveShotSizePatch(
  value: NodeFlowShotSize | null | undefined,
  current: NodeFlowShotSize | null,
): NodeFlowShotSize | null {
  if (value === undefined) return current;
  if (value === null) return null;
  return isShotSize(value) ? value : current;
}

/** undefined keeps the current dialogue; null/"" clears it. */
function resolveDialoguePatch(value: string | null | undefined, current: string): string {
  if (value === undefined) return current;
  if (value === null) return "";
  return normalizeDialogue(value);
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Trimmed media URL, or null when empty/over the shared schema cap. */
function normalizeMediaUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MEDIA_URL_MAX_LENGTH) return null;
  return trimmed;
}

/** Trimmed media display name, or null when empty; capped at the shared schema length. */
function normalizeMediaName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, MEDIA_NAME_MAX_LENGTH);
}

/**
 * Patch semantics for uploaded media URLs: undefined keeps the current value, null/"" clears it,
 * an invalid (non http/https or over-long) URL is ignored and keeps the current value.
 */
function resolveMediaUrlPatch(
  value: string | null | undefined,
  current: string | null,
): string | null {
  if (value === undefined) return current;
  if (value === null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > MEDIA_URL_MAX_LENGTH || !isHttpUrl(trimmed)) return current;
  return trimmed;
}

/** Patch semantics for uploaded media names: undefined keeps current, null/"" clears. */
function resolveMediaNamePatch(
  value: string | null | undefined,
  current: string | null,
): string | null {
  if (value === undefined) return current;
  if (value === null) return null;
  return normalizeMediaName(value);
}

function isMusicTrack(value: unknown): value is NodeFlowMusicTrack {
  return typeof value === "string" && MUSIC_TRACK_SET.has(value);
}

function clampAudioVolume(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

/** Merge persisted/partial audio settings with the defaults; clamps volumes, ignores junk. */
function normalizeAudio(
  audio: Partial<NodeFlowTimelineAudioPlan> | undefined,
): NodeFlowTimelineAudioPlan {
  const musicTrack = audio?.musicTrack;
  return {
    musicTrack: isMusicTrack(musicTrack) ? musicTrack : NODE_FLOW_MUSIC_DEFAULTS.musicTrack,
    musicVolume: clampAudioVolume(audio?.musicVolume, NODE_FLOW_MUSIC_DEFAULTS.musicVolume),
    shotAudioVolume: clampAudioVolume(
      audio?.shotAudioVolume,
      NODE_FLOW_MUSIC_DEFAULTS.shotAudioVolume,
    ),
    duckMusic:
      typeof audio?.duckMusic === "boolean" ? audio.duckMusic : NODE_FLOW_MUSIC_DEFAULTS.duckMusic,
    musicUrl: normalizeMediaUrl(audio?.musicUrl),
    musicName: normalizeMediaName(audio?.musicName),
  };
}

function audioEquals(left: NodeFlowTimelineAudioPlan, right: NodeFlowTimelineAudioPlan): boolean {
  return (
    left.musicTrack === right.musicTrack &&
    left.musicVolume === right.musicVolume &&
    left.shotAudioVolume === right.shotAudioVolume &&
    left.duckMusic === right.duckMusic &&
    left.musicUrl === right.musicUrl &&
    left.musicName === right.musicName
  );
}

/**
 * Persist only non-default audio; a defaults-only plan keeps the timeline field minimal. The
 * custom music URL/name are optional on top of the four base fields and only written when set.
 */
function persistedAudio(audio: NodeFlowTimelineAudioPlan): NodeFlowTimelineAudio | undefined {
  const normalized = normalizeAudio(audio);
  if (audioEquals(normalized, NODE_FLOW_MUSIC_DEFAULTS)) return undefined;
  const record: NodeFlowTimelineAudio = {
    musicTrack: normalized.musicTrack,
    musicVolume: normalized.musicVolume,
    shotAudioVolume: normalized.shotAudioVolume,
    duckMusic: normalized.duckMusic,
  };
  if (normalized.musicUrl) record.musicUrl = normalized.musicUrl;
  if (normalized.musicName) record.musicName = normalized.musicName;
  return record;
}

/**
 * Build the effective timeline: persisted shot order and trims first, then every remaining video
 * node in canvas reading order with default full-length trims.
 */
export function buildNodeFlowTimeline(document: NodeFlowDocument): NodeFlowTimelinePlan {
  const videoNodes = document.nodes.filter((node) => node.type === "video");
  const nodesById = new Map(videoNodes.map((node) => [node.id, node]));
  const ordered: NodeFlowNode[] = [];
  const placed = new Set<string>();
  for (const shot of document.timeline?.shots ?? []) {
    const node = nodesById.get(shot.nodeId);
    if (!node || placed.has(node.id)) continue;
    placed.add(node.id);
    ordered.push(node);
  }
  ordered.push(...videoNodes.filter((node) => !placed.has(node.id)).sort(compareReadingOrder));

  const shots = ordered.map((node): NodeFlowTimelineShotPlan => {
    const sourceDuration = sourceDurationForNode(document, node);
    const { trimStart, trimEnd, narration, voiceoverUrl, voiceoverName, shotSize, dialogue } =
      persistedOverrides(document, node.id, sourceDuration);
    const run = getNodeFlowRun(document, node.id) ?? null;
    return {
      nodeId: node.id,
      title: node.title.trim(),
      mediaUrl: node.media?.url ?? latestVideoResultUrl(run),
      sourceDuration,
      trimStart,
      trimEnd,
      duration: Math.max(0, trimEnd - trimStart),
      status: getNodeFlowRunLifecycle(document, node.id).kind,
      narration,
      voiceoverUrl,
      voiceoverName,
      shotSize,
      dialogue,
    };
  });

  return {
    shots,
    transition: document.timeline?.transition ?? "cut",
    totalSeconds: shots.reduce((total, shot) => total + shot.duration, 0),
    audio: normalizeAudio(document.timeline?.audio),
  };
}

/**
 * Persisted timeline shot for a plan shot. A reversed/empty trim window cannot be persisted
 * (the document schema requires a forward range), so it degrades to "full source".
 */
function persistedShot(shot: NodeFlowTimelineShotPlan): NodeFlowTimelineShot {
  const trimStart = Number.isFinite(shot.trimStart) ? Math.max(0, shot.trimStart) : 0;
  const trimEnd = Number.isFinite(shot.trimEnd) ? shot.trimEnd : trimStart;
  const record: NodeFlowTimelineShot =
    trimEnd <= trimStart ? { nodeId: shot.nodeId } : { nodeId: shot.nodeId, trimStart, trimEnd };
  const narration = normalizeNarration(shot.narration);
  if (narration) record.narration = narration;
  const voiceoverUrl = normalizeMediaUrl(shot.voiceoverUrl);
  if (voiceoverUrl) record.voiceoverUrl = voiceoverUrl;
  const voiceoverName = normalizeMediaName(shot.voiceoverName);
  if (voiceoverName) record.voiceoverName = voiceoverName;
  const shotSize = normalizeShotSize(shot.shotSize);
  if (shotSize) record.shotSize = shotSize;
  const dialogue = normalizeDialogue(shot.dialogue);
  if (dialogue) record.dialogue = dialogue;
  return record;
}

function timelineEquals(
  left: NonNullable<NodeFlowDocument["timeline"]>,
  right: NonNullable<NodeFlowDocument["timeline"]>,
): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function withoutTimeline(document: NodeFlowDocument): NodeFlowDocument {
  if (document.timeline === undefined) return document;
  const next = { ...document };
  delete next.timeline;
  return next;
}

/**
 * Write a plan back into `timeline` without touching the graph slices.
 *
 * Shots are filtered to existing video nodes and deduplicated so every returned document satisfies
 * the shared document schema; an empty timeline removes the field (the schema forbids empty lists).
 */
function writeTimeline(
  document: NodeFlowDocument,
  shots: readonly NodeFlowTimelineShotPlan[],
  transition: NodeFlowTimelineTransition,
  audio: NodeFlowTimelineAudioPlan,
): NodeFlowDocument {
  const videoIds = new Set(
    document.nodes.filter((node) => node.type === "video").map((node) => node.id),
  );
  const seen = new Set<string>();
  const records: NodeFlowTimelineShot[] = [];
  for (const shot of shots) {
    if (!videoIds.has(shot.nodeId) || seen.has(shot.nodeId)) continue;
    seen.add(shot.nodeId);
    records.push(persistedShot(shot));
  }
  if (records.length === 0) return withoutTimeline(document);
  const timeline: NodeFlowTimeline = { shots: records, transition };
  const audioRecord = persistedAudio(audio);
  if (audioRecord) timeline.audio = audioRecord;
  if (document.timeline && timelineEquals(document.timeline, timeline)) return document;
  return { ...document, timeline };
}

/** Persist the plan's order, trims and transition. Graph slices keep their references. */
export function withNodeFlowTimeline(
  document: NodeFlowDocument,
  plan: NodeFlowTimelinePlan,
): NodeFlowDocument {
  return writeTimeline(document, plan.shots, plan.transition, plan.audio);
}

/** Swap a shot with its neighbour; boundary/unknown moves leave the document untouched. */
export function moveNodeFlowTimelineShot(
  document: NodeFlowDocument,
  nodeId: string,
  direction: -1 | 1,
): NodeFlowDocument {
  const plan = buildNodeFlowTimeline(document);
  const index = plan.shots.findIndex((shot) => shot.nodeId === nodeId);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= plan.shots.length) return document;
  const shots = [...plan.shots];
  const [moved] = shots.splice(index, 1);
  if (!moved) return document;
  shots.splice(target, 0, moved);
  return withNodeFlowTimeline(document, { ...plan, shots });
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

/**
 * Update one shot's trim window against the current effective plan.
 *
 * clamps: start ≥ 0 and ≤ source duration; end > start + 0.2; end ≤ source duration + 0.5 (the
 * export engine clamps to the decoded clip, so the editor can hold a little over the declared end).
 */
export function updateNodeFlowTimelineShot(
  document: NodeFlowDocument,
  nodeId: string,
  patch: {
    trimStart?: number;
    trimEnd?: number;
    narration?: string;
    voiceoverUrl?: string | null;
    voiceoverName?: string | null;
    shotSize?: NodeFlowShotSize | null;
    dialogue?: string | null;
  },
): NodeFlowDocument {
  const plan = buildNodeFlowTimeline(document);
  const shot = plan.shots.find((entry) => entry.nodeId === nodeId);
  if (!shot) return document;

  const sourceDuration = Math.max(0, shot.sourceDuration);
  const requestedStart = patch.trimStart;
  const requestedEnd = patch.trimEnd;
  let trimStart =
    requestedStart !== undefined && Number.isFinite(requestedStart)
      ? requestedStart
      : shot.trimStart;
  let trimEnd =
    requestedEnd !== undefined && Number.isFinite(requestedEnd) ? requestedEnd : shot.trimEnd;
  trimStart = clamp(trimStart, 0, sourceDuration);
  trimEnd = clamp(trimEnd, trimStart + MIN_SHOT_DURATION, sourceDuration + TRIM_END_TOLERANCE);

  const requestedNarration = patch.narration;
  const narration =
    typeof requestedNarration === "string"
      ? normalizeNarration(requestedNarration)
      : shot.narration;
  const voiceoverUrl = resolveMediaUrlPatch(patch.voiceoverUrl, shot.voiceoverUrl);
  const voiceoverName = resolveMediaNamePatch(patch.voiceoverName, shot.voiceoverName);
  const shotSize = resolveShotSizePatch(patch.shotSize, shot.shotSize);
  const dialogue = resolveDialoguePatch(patch.dialogue, shot.dialogue);

  const shots = plan.shots.map((entry) =>
    entry.nodeId === nodeId
      ? {
          ...entry,
          trimStart,
          trimEnd,
          duration: trimEnd - trimStart,
          narration,
          voiceoverUrl,
          voiceoverName,
          shotSize,
          dialogue,
        }
      : entry,
  );
  return withNodeFlowTimeline(document, { ...plan, shots });
}

/** Persist the transition used between every pair of shots. */
export function setNodeFlowTimelineTransition(
  document: NodeFlowDocument,
  transition: NodeFlowTimelineTransition,
): NodeFlowDocument {
  return withNodeFlowTimeline(document, { ...buildNodeFlowTimeline(document), transition });
}

/**
 * Merge soundtrack settings into the effective plan and persist them.
 *
 * Volumes clamp to [0, 1]; an unknown music track, a non-boolean duck value or a non-finite volume
 * keeps the current value. The soundtrack is persisted as a full object only when at least one
 * field differs from the defaults, and a patch that changes nothing returns the document by
 * reference.
 */
export function setNodeFlowTimelineAudio(
  document: NodeFlowDocument,
  patch: Partial<NodeFlowTimelineAudioPlan>,
): NodeFlowDocument {
  const plan = buildNodeFlowTimeline(document);
  const current = plan.audio;
  const next: NodeFlowTimelineAudioPlan = {
    musicTrack: isMusicTrack(patch.musicTrack) ? patch.musicTrack : current.musicTrack,
    musicVolume:
      patch.musicVolume === undefined
        ? current.musicVolume
        : clampAudioVolume(patch.musicVolume, current.musicVolume),
    shotAudioVolume:
      patch.shotAudioVolume === undefined
        ? current.shotAudioVolume
        : clampAudioVolume(patch.shotAudioVolume, current.shotAudioVolume),
    duckMusic: typeof patch.duckMusic === "boolean" ? patch.duckMusic : current.duckMusic,
    musicUrl: resolveMediaUrlPatch(patch.musicUrl, current.musicUrl),
    musicName: resolveMediaNamePatch(patch.musicName, current.musicName),
  };
  if (audioEquals(next, current)) return document;
  return withNodeFlowTimeline(document, { ...plan, audio: next });
}

/**
 * Lazily materialize the default timeline before the first edit/export. Newly created video nodes
 * join the persisted order and missing trims are written; an already-normalized document is
 * returned by reference so callers can cheaply skip a canvas save.
 */
export function normalizeNodeFlowTimeline(document: NodeFlowDocument): NodeFlowDocument {
  return withNodeFlowTimeline(document, buildNodeFlowTimeline(document));
}

/**
 * Prune deleted canvas nodes from the persisted timeline.
 *
 * Called by node deletion before the document is committed: shots keep their order, trims and the
 * transition, a timeline with no shots left is removed entirely (the shared schema forbids empty
 * timelines), and already-dangling shots are repaired on the same pass. Returns the input by
 * reference when nothing had to be pruned so callers can skip redundant canvas saves.
 */
export function withoutNodeFlowTimelineShots(
  document: NodeFlowDocument,
  removedNodeIds: Iterable<string>,
): NodeFlowDocument {
  const timeline = document.timeline;
  if (!timeline) return document;
  const removed = new Set(removedNodeIds);
  const videoIds = new Set(
    document.nodes.filter((node) => node.type === "video").map((node) => node.id),
  );
  const shots = timeline.shots.filter(
    (shot) => !removed.has(shot.nodeId) && videoIds.has(shot.nodeId),
  );
  if (shots.length === timeline.shots.length) return document;
  if (shots.length === 0) return withoutTimeline(document);
  return { ...document, timeline: { ...timeline, shots } };
}

/**
 * Subtitle cues for burn-in and SRT export, derived from the plan's trimmed shot durations.
 *
 * The clock accumulates every shot (narration or not). A narrated shot gets a window 0.2 s after
 * its start and 0.15 s before its end; when the shot is too short for that inside window the whole
 * shot is used. `shotIndex` is 0-based in `plan.shots`; empty narration produces no cue.
 */
export function getNodeFlowTimelineSubtitleCues(
  plan: NodeFlowTimelinePlan,
): NodeFlowTimelineSubtitleCue[] {
  const cues: NodeFlowTimelineSubtitleCue[] = [];
  let shotStart = 0;
  plan.shots.forEach((shot, shotIndex) => {
    const shotDuration = Math.max(0, shot.trimEnd - shot.trimStart);
    const shotEnd = shotStart + shotDuration;
    const text = normalizeNarration(shot.narration);
    if (text) {
      let startSeconds = shotStart + SUBTITLE_LEAD_IN_SECONDS;
      let endSeconds = shotEnd - SUBTITLE_TAIL_SECONDS;
      if (endSeconds - startSeconds < SUBTITLE_MIN_SECONDS) {
        startSeconds = shotStart;
        endSeconds = shotEnd;
      }
      cues.push({ shotIndex, startSeconds, endSeconds, text });
    }
    shotStart = shotEnd;
  });
  return cues;
}

/** SRT timestamp: cue seconds rounded to milliseconds, `HH` grows past two digits if needed. */
function formatSrtTimestamp(seconds: number): string {
  const totalMilliseconds = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(totalMilliseconds / 3_600_000);
  const minutes = Math.floor((totalMilliseconds % 3_600_000) / 60_000);
  const wholeSeconds = Math.floor((totalMilliseconds % 60_000) / 1000);
  const milliseconds = totalMilliseconds % 1000;
  const pad = (value: number, length: number) => String(value).padStart(length, "0");
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(wholeSeconds, 2)},${pad(milliseconds, 3)}`;
}

/** A subtitle line cannot contain newlines, so inner line breaks fold into a single space. */
function foldSrtText(text: string): string {
  return text.replace(/\s*\n\s*/g, " ").trim();
}

/**
 * Standard SRT for the plan's narration. Cue blocks are separated by a blank line and the file ends
 * with a single newline; a plan without narration returns "".
 */
export function buildNodeFlowSrt(plan: NodeFlowTimelinePlan): string {
  const cues = getNodeFlowTimelineSubtitleCues(plan);
  if (cues.length === 0) return "";
  const blocks = cues.map(
    (cue, index) =>
      `${index + 1}\n${formatSrtTimestamp(cue.startSeconds)} --> ${formatSrtTimestamp(cue.endSeconds)}\n${foldSrtText(cue.text)}`,
  );
  return `${blocks.join("\n\n")}\n`;
}

/**
 * Voiceover windows for the export mixer, in shot order: one window per shot that has an uploaded
 * voiceover, spanning the whole trimmed shot (`shotStart` → `shotEnd`). The export engine clamps the
 * window again to the decoded audio duration and ducks the music while a real voice is playing.
 */
export function getNodeFlowTimelineVoiceoverUrls(
  plan: NodeFlowTimelinePlan,
): Array<{ shotIndex: number; startSeconds: number; endSeconds: number; url: string }> {
  const windows: Array<{
    shotIndex: number;
    startSeconds: number;
    endSeconds: number;
    url: string;
  }> = [];
  let shotStart = 0;
  plan.shots.forEach((shot, shotIndex) => {
    const shotDuration = Math.max(0, shot.trimEnd - shot.trimStart);
    const shotEnd = shotStart + shotDuration;
    const url = normalizeMediaUrl(shot.voiceoverUrl);
    if (url) windows.push({ shotIndex, startSeconds: shotStart, endSeconds: shotEnd, url });
    shotStart = shotEnd;
  });
  return windows;
}

export {
  applyNodeFlowFilmTemplate,
  applyNodeFlowStoryboardCsv,
  buildNodeFlowFilmTemplate,
  buildNodeFlowStoryboardCsv,
  type NodeFlowFilmTemplate,
  type NodeFlowStoryboardCsvRow,
  parseNodeFlowFilmTemplate,
  parseNodeFlowStoryboardCsv,
} from "./node-flow-storyboard-csv";
