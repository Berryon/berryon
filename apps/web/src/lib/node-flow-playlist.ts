import type {
  NodeFlowDocument,
  NodeFlowFilmQuality,
  NodeFlowNode,
  NodeFlowPlaylist,
  NodeFlowPlaylistClip,
} from "@repo/shared";
import { getNodeFlowNodeSize } from "./node-flow";
import { getNodeFlowRunLifecycle } from "./node-flow-run-lifecycle";
import {
  getNodeFlowVideoSourceDuration,
  NODE_FLOW_MUSIC_DEFAULTS,
  NODE_FLOW_TIMELINE_DEFAULT_EXPORT_QUALITY,
  type NodeFlowTimelinePlan,
  type NodeFlowTimelineShotPlan,
} from "./node-flow-timeline";

/**
 * P0 playlist node model: an ordered, trimmable list of existing video clips
 * living on the canvas as its own node.
 *
 * The playlist never owns media: it references video nodes by id and stores only per-clip trim
 * windows, so the canvas keeps one source of truth for clips. Everything here is pure and
 * immutable; mutations return the input document by reference when they would change nothing and
 * every changed output satisfies the shared document schema.
 */

const PLAYLIST_GAP = 80;
const FALLBACK_CLIP_DURATION = 5;
const MIN_CLIP_DURATION = 0.5;

export interface NodeFlowPlaylistClipView {
  /** 0-based index in the playlist's clip list (including missing clips, for mutations). */
  index: number;
  nodeId: string;
  title: string;
  url: string;
  trimStart: number;
  trimEnd: number;
  /** Usable source duration of the clip (falls back to trimEnd for unknown nodes). */
  duration: number;
}

export interface NodeFlowPlaylistSummary {
  clipCount: number;
  totalSeconds: number;
  missingClipCount: number;
}

export interface NodeFlowPlaylistCreateOptions {
  id?: string;
  title?: string;
  position?: { x: number; y: number };
}

export interface NodeFlowPlaylistCreateResult {
  document: NodeFlowDocument;
  playlistId: string | null;
}

export type NodeFlowPlaylistNode = NodeFlowNode & {
  type: "playlist";
  playlist: NodeFlowPlaylist;
};

/** True when the node is a playlist node carrying its clip list. */
export function isNodeFlowPlaylistNode(node: NodeFlowNode): node is NodeFlowPlaylistNode {
  return node.type === "playlist" && node.playlist !== undefined;
}

function playlistNodeOf(
  document: NodeFlowDocument,
  playlistId: string,
): NodeFlowPlaylistNode | null {
  const node = document.nodes.find((entry) => entry.id === playlistId);
  return node && isNodeFlowPlaylistNode(node) ? node : null;
}

/** nodeId → full source duration from the effective timeline plan (frozen run or draft). */
function sourceDurations(document: NodeFlowDocument): Map<string, number> {
  const durations = new Map<string, number>();
  for (const node of document.nodes) {
    if (
      node.type === "video" &&
      Number.isFinite(node.media?.duration) &&
      (node.media?.duration ?? 0) > 0
    ) {
      durations.set(node.id, node.media?.duration as number);
    }
  }
  // Every video node resolves a duration (frozen run, then draft), not only timeline shots: the
  // timeline no longer implicitly includes every video node.
  for (const node of document.nodes) {
    if (node.type !== "video" || durations.has(node.id)) continue;
    const duration = getNodeFlowVideoSourceDuration(document, node);
    if (Number.isFinite(duration) && duration > 0) durations.set(node.id, duration);
  }
  return durations;
}

function sourceDurationFor(document: NodeFlowDocument, nodeId: string): number | null {
  const duration = sourceDurations(document).get(nodeId);
  return duration === undefined ? null : duration;
}

function defaultPlaylistPosition(sourceNodes: readonly NodeFlowNode[]): { x: number; y: number } {
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  for (const node of sourceNodes) {
    const size = getNodeFlowNodeSize(node);
    minY = Math.min(minY, node.position.y);
    maxX = Math.max(maxX, node.position.x + size.width);
  }
  return {
    x: Number.isFinite(maxX) ? maxX + PLAYLIST_GAP : PLAYLIST_GAP,
    y: Number.isFinite(minY) ? minY : 0,
  };
}

function replacePlaylistClips(
  document: NodeFlowDocument,
  playlistId: string,
  nextClips: NodeFlowPlaylistClip[] | null,
): NodeFlowDocument {
  if (!nextClips) return document;
  const index = document.nodes.findIndex((node) => node.id === playlistId);
  const playlistNode = index === -1 ? null : document.nodes[index];
  if (!playlistNode || !isNodeFlowPlaylistNode(playlistNode)) return document;
  const nodes = [...document.nodes];
  // Keep the playlist's other settings (export resolution) when its clips change.
  nodes[index] = { ...playlistNode, playlist: { ...playlistNode.playlist, clips: nextClips } };
  return { ...document, nodes };
}

/** Persist the playlist's export resolution; an unknown playlist or no-op returns the document. */
export function setNodeFlowPlaylistExportQuality(
  document: NodeFlowDocument,
  playlistId: string,
  exportQuality: NodeFlowFilmQuality,
): NodeFlowDocument {
  const index = document.nodes.findIndex((node) => node.id === playlistId);
  const playlistNode = index === -1 ? null : document.nodes[index];
  if (!playlistNode || !isNodeFlowPlaylistNode(playlistNode)) return document;
  if (
    (playlistNode.playlist.exportQuality ?? NODE_FLOW_TIMELINE_DEFAULT_EXPORT_QUALITY) ===
    exportQuality
  )
    return document;
  const { exportQuality: _previous, ...playlist } = playlistNode.playlist;
  const nodes = [...document.nodes];
  nodes[index] = {
    ...playlistNode,
    playlist:
      exportQuality === NODE_FLOW_TIMELINE_DEFAULT_EXPORT_QUALITY
        ? playlist
        : { ...playlist, exportQuality },
  };
  return { ...document, nodes };
}

/**
 * Create a playlist node from the selected video nodes (in the caller's order, deduplicated).
 *
 * Only existing video nodes with media are eligible. Each clip starts as the full source window
 * (`trimStart: 0`, `trimEnd: sourceDuration`, falling back to 5s). The node lands to the right of
 * the source nodes' bounding box unless a position is supplied. Returns the input document and
 * `playlistId: null` when no source qualifies.
 */
export function createNodeFlowPlaylist(
  document: NodeFlowDocument,
  sourceNodeIds: readonly string[],
  options: NodeFlowPlaylistCreateOptions = {},
): NodeFlowPlaylistCreateResult {
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const seen = new Set<string>();
  const sources: NodeFlowNode[] = [];
  for (const nodeId of sourceNodeIds) {
    if (seen.has(nodeId)) continue;
    seen.add(nodeId);
    const node = nodesById.get(nodeId);
    if (!node) continue;
    if (node.type !== "video" || !node.media?.url) continue;
    sources.push(node);
  }
  if (sources.length === 0) return { document, playlistId: null };

  const durations = sourceDurations(document);
  const clips: NodeFlowPlaylistClip[] = sources.map((node) => ({
    nodeId: node.id,
    trimStart: 0,
    trimEnd: durations.get(node.id) ?? FALLBACK_CLIP_DURATION,
  }));
  const playlistId = options.id ?? crypto.randomUUID();
  const playlistNode: NodeFlowNode = {
    id: playlistId,
    type: "playlist",
    position: options.position ?? defaultPlaylistPosition(sources),
    title: options.title ?? "Playlist",
    media: null,
    draft: { prompt: "", count: 1 },
    origin: null,
    playlist: { clips },
  };
  return {
    document: { ...document, nodes: [...document.nodes, playlistNode] },
    playlistId,
  };
}

/** Resolve the playlist's clips to playable views, skipping nodes that were deleted/invalidated. */
export function getNodeFlowPlaylistClips(
  document: NodeFlowDocument,
  playlistId: string,
): NodeFlowPlaylistClipView[] {
  const playlistNode = playlistNodeOf(document, playlistId);
  if (!playlistNode) return [];
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const durations = sourceDurations(document);
  const clips: NodeFlowPlaylistClipView[] = [];
  playlistNode.playlist.clips.forEach((clip, index) => {
    const node = nodesById.get(clip.nodeId);
    if (!node) return;
    if (node.type !== "video" || !node.media?.url) return;
    clips.push({
      index,
      nodeId: node.id,
      title: node.title.trim(),
      url: node.media.url,
      trimStart: clip.trimStart,
      trimEnd: clip.trimEnd,
      duration: durations.get(node.id) ?? clip.trimEnd,
    });
  });
  return clips;
}

/** Counts for the playlist header: total clips, rendered seconds and dangling references. */
export function getNodeFlowPlaylistSummary(
  document: NodeFlowDocument,
  playlistId: string,
): NodeFlowPlaylistSummary {
  const playlistNode = playlistNodeOf(document, playlistId);
  if (!playlistNode) return { clipCount: 0, totalSeconds: 0, missingClipCount: 0 };
  const clips = getNodeFlowPlaylistClips(document, playlistId);
  const totalSeconds = clips.reduce(
    (total, clip) => total + Math.max(0, clip.trimEnd - clip.trimStart),
    0,
  );
  return {
    clipCount: playlistNode.playlist.clips.length,
    totalSeconds,
    missingClipCount: playlistNode.playlist.clips.length - clips.length,
  };
}

/** Move a clip inside the playlist; out-of-range/no-op moves return the same document. */
export function moveNodeFlowPlaylistClip(
  document: NodeFlowDocument,
  playlistId: string,
  fromIndex: number,
  toIndex: number,
): NodeFlowDocument {
  const playlistNode = playlistNodeOf(document, playlistId);
  if (!playlistNode) return document;
  const clips = playlistNode.playlist.clips;
  if (!Number.isInteger(fromIndex) || !Number.isInteger(toIndex)) return document;
  if (fromIndex < 0 || fromIndex >= clips.length || toIndex < 0 || toIndex >= clips.length)
    return document;
  if (fromIndex === toIndex) return document;
  const next = [...clips];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) return document;
  next.splice(toIndex, 0, moved);
  return replacePlaylistClips(document, playlistId, next);
}

/** Remove one clip; an invalid index returns the same document. */
export function removeNodeFlowPlaylistClip(
  document: NodeFlowDocument,
  playlistId: string,
  index: number,
): NodeFlowDocument {
  const playlistNode = playlistNodeOf(document, playlistId);
  if (!playlistNode) return document;
  if (!Number.isInteger(index) || index < 0 || index >= playlistNode.playlist.clips.length)
    return document;
  return replacePlaylistClips(
    document,
    playlistId,
    playlistNode.playlist.clips.filter((_clip, clipIndex) => clipIndex !== index),
  );
}

/**
 * Set one clip's trim window. Non-finite/negative values are ignored; the window clamps to
 * `[0, sourceDuration]` and keeps at least 0.5s. Invalid or unchanged values return the document.
 */
export function setNodeFlowPlaylistClipTrim(
  document: NodeFlowDocument,
  playlistId: string,
  index: number,
  trimStart: number,
  trimEnd: number,
): NodeFlowDocument {
  const playlistNode = playlistNodeOf(document, playlistId);
  if (!playlistNode) return document;
  const clip = playlistNode.playlist.clips[index];
  if (!clip) return document;
  if (!Number.isFinite(trimStart) || !Number.isFinite(trimEnd)) return document;
  if (trimStart < 0 || trimEnd <= 0) return document;

  const sourceDuration =
    sourceDurationFor(document, clip.nodeId) ?? Math.max(clip.trimEnd, MIN_CLIP_DURATION);
  const start = Math.max(0, trimStart);
  let end = Math.min(trimEnd, sourceDuration);
  if (!(end > start)) return document;
  if (end - start < MIN_CLIP_DURATION) {
    if (start + MIN_CLIP_DURATION > sourceDuration) return document;
    end = start + MIN_CLIP_DURATION;
  }
  if (start === clip.trimStart && end === clip.trimEnd) return document;

  return replacePlaylistClips(
    document,
    playlistId,
    playlistNode.playlist.clips.map((entry, clipIndex) =>
      clipIndex === index ? { ...entry, trimStart: start, trimEnd: end } : entry,
    ),
  );
}

/**
 * Split one clip at `atSeconds` into two consecutive clips of the same source node. Both halves
 * must keep at least 0.5s; otherwise the document is returned unchanged.
 */
export function splitNodeFlowPlaylistClip(
  document: NodeFlowDocument,
  playlistId: string,
  index: number,
  atSeconds: number,
): NodeFlowDocument {
  const playlistNode = playlistNodeOf(document, playlistId);
  if (!playlistNode) return document;
  const clip = playlistNode.playlist.clips[index];
  if (!clip || !Number.isInteger(index)) return document;
  if (!Number.isFinite(atSeconds)) return document;
  if (atSeconds - clip.trimStart < MIN_CLIP_DURATION) return document;
  if (clip.trimEnd - atSeconds < MIN_CLIP_DURATION) return document;
  const first: NodeFlowPlaylistClip = {
    nodeId: clip.nodeId,
    trimStart: clip.trimStart,
    trimEnd: atSeconds,
  };
  const second: NodeFlowPlaylistClip = {
    nodeId: clip.nodeId,
    trimStart: atSeconds,
    trimEnd: clip.trimEnd,
  };
  return replacePlaylistClips(document, playlistId, [
    ...playlistNode.playlist.clips.slice(0, index),
    first,
    second,
    ...playlistNode.playlist.clips.slice(index + 1),
  ]);
}

/**
 * Build a `NodeFlowTimelinePlan` from the playlist so the existing film exporter can render it:
 * shots follow clip order, narrations/voiceovers/storyboard metadata are empty, the transition is
 * a hard cut and the soundtrack is the no-music default. Returns null when no clip resolves.
 */
export function buildNodeFlowPlaylistPlan(
  document: NodeFlowDocument,
  playlistId: string,
): NodeFlowTimelinePlan | null {
  const playlistNode = playlistNodeOf(document, playlistId);
  if (!playlistNode) return null;
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const durations = sourceDurations(document);

  const shots: NodeFlowTimelineShotPlan[] = [];
  for (const clip of playlistNode.playlist.clips) {
    const node = nodesById.get(clip.nodeId);
    if (!node) continue;
    if (node.type !== "video" || !node.media?.url) continue;
    const duration = Math.max(0, clip.trimEnd - clip.trimStart);
    shots.push({
      nodeId: node.id,
      title: node.title.trim(),
      mediaUrl: node.media.url,
      sourceDuration: durations.get(node.id) ?? Math.max(clip.trimEnd, FALLBACK_CLIP_DURATION),
      trimStart: clip.trimStart,
      trimEnd: clip.trimEnd,
      duration,
      status: getNodeFlowRunLifecycle(document, node.id).kind,
      narration: "",
      voiceoverUrl: null,
      voiceoverName: null,
      shotSize: null,
      dialogue: "",
    });
  }
  if (shots.length === 0) return null;

  return {
    shots,
    transition: "cut",
    totalSeconds: shots.reduce((total, shot) => total + shot.duration, 0),
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS },
    exportQuality: playlistNode.playlist.exportQuality ?? NODE_FLOW_TIMELINE_DEFAULT_EXPORT_QUALITY,
  };
}

/** One playlist row including dangling clips; used by the editor so missing rows stay removable. */
export interface NodeFlowPlaylistRow {
  index: number;
  nodeId: string;
  title: string;
  url: string | null;
  trimStart: number;
  trimEnd: number;
  duration: number;
  missing: boolean;
}

/** Every playlist slot in raw order, resolving valid media and flagging dangling source nodes. */
export function getNodeFlowPlaylistRows(
  document: NodeFlowDocument,
  playlistId: string,
): NodeFlowPlaylistRow[] {
  const playlist = document.nodes.find(
    (node) => node.id === playlistId && node.type === "playlist",
  );
  const rawClips = playlist?.playlist?.clips ?? [];
  const resolved = new Map(
    getNodeFlowPlaylistClips(document, playlistId).map((clip) => [clip.index, clip]),
  );
  return rawClips.map((clip, index) => {
    const view = resolved.get(index);
    return view
      ? { ...view, missing: false }
      : {
          index,
          nodeId: clip.nodeId,
          title: clip.nodeId,
          url: null,
          trimStart: clip.trimStart,
          trimEnd: clip.trimEnd,
          duration: Math.max(0, clip.trimEnd - clip.trimStart),
          missing: true,
        };
  });
}

/** Drop every playlist clip whose source node is gone/non-video; same reference when clean. */
export function removeNodeFlowPlaylistMissingClips(
  document: NodeFlowDocument,
  playlistId: string,
): NodeFlowDocument {
  const rows = getNodeFlowPlaylistRows(document, playlistId);
  const missing = new Set(rows.filter((row) => row.missing).map((row) => row.index));
  if (missing.size === 0) return document;
  const playlist = document.nodes.find(
    (node) => node.id === playlistId && node.type === "playlist",
  );
  if (!playlist?.playlist) return document;
  const clips = playlist.playlist.clips.filter((_, index) => !missing.has(index));
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === playlistId ? { ...node, playlist: { ...playlist.playlist, clips } } : node,
    ),
  };
}

/** One unique source video behind a playlist, for "download original clips" flows. */
export interface NodeFlowPlaylistOriginalMedia {
  nodeId: string;
  title: string;
  url: string;
}

function eligibleSourceVideo(document: NodeFlowDocument, nodeId: string): NodeFlowNode | null {
  const node = document.nodes.find((entry) => entry.id === nodeId);
  if (!node) return null;
  if (node.type !== "video" || !node.media?.url) return null;
  return node;
}

/**
 * Append source video nodes to an existing playlist.
 *
 * Input order is preserved; duplicate ids (within the call or already present) and ineligible
 * nodes (missing, non-video, no media URL) are skipped. New clips start as full-length windows
 * (`trimStart: 0`, `trimEnd: sourceDuration`, falling back to 5s). Returns the document by
 * reference when the playlist is invalid or nothing was appended.
 */
export function addNodeFlowPlaylistClips(
  document: NodeFlowDocument,
  playlistId: string,
  nodeIds: readonly string[],
): NodeFlowDocument {
  const index = document.nodes.findIndex((entry) => entry.id === playlistId);
  const playlistNode = index === -1 ? null : document.nodes[index];
  if (playlistNode?.type !== "playlist") return document;
  const existingClips = playlistNode.playlist?.clips ?? [];
  const durations = sourceDurations(document);
  const present = new Set(existingClips.map((clip) => clip.nodeId));
  const seen = new Set<string>();
  const appended: NodeFlowPlaylistClip[] = [];
  for (const nodeId of nodeIds) {
    if (seen.has(nodeId)) continue;
    seen.add(nodeId);
    if (present.has(nodeId)) continue;
    if (!eligibleSourceVideo(document, nodeId)) continue;
    present.add(nodeId);
    appended.push({
      nodeId,
      trimStart: 0,
      trimEnd: durations.get(nodeId) ?? FALLBACK_CLIP_DURATION,
    });
  }
  if (appended.length === 0) return document;
  const nodes = [...document.nodes];
  nodes[index] = {
    ...playlistNode,
    playlist: { ...playlistNode.playlist, clips: [...existingClips, ...appended] },
  };
  return { ...document, nodes };
}

/**
 * Replace the source video behind one playlist slot.
 *
 * The slot keeps its position but resets to a full-length window of the new source
 * (`trimStart: 0`, `trimEnd: sourceDuration`). Invalid indices/sources and replacing with the same
 * source+window return the document by reference.
 */
export function replaceNodeFlowPlaylistClip(
  document: NodeFlowDocument,
  playlistId: string,
  index: number,
  nodeId: string,
): NodeFlowDocument {
  const playlistNode = playlistNodeOf(document, playlistId);
  if (!playlistNode) return document;
  const clips = playlistNode.playlist.clips;
  if (!Number.isInteger(index) || index < 0 || index >= clips.length) return document;
  const source = eligibleSourceVideo(document, nodeId);
  if (!source) return document;
  const clip = clips[index];
  if (!clip) return document;
  const trimEnd = sourceDurationFor(document, nodeId) ?? FALLBACK_CLIP_DURATION;
  if (clip.nodeId === nodeId && clip.trimStart === 0 && clip.trimEnd === trimEnd) return document;
  return replacePlaylistClips(
    document,
    playlistId,
    clips.map((entry, clipIndex) =>
      clipIndex === index ? { nodeId, trimStart: 0, trimEnd } : entry,
    ),
  );
}

/**
 * Unique source videos of a playlist in raw clip order, for downloading original clips. Repeated
 * clips of the same source appear once; dangling/non-video/media-less references are skipped.
 */
export function getNodeFlowPlaylistOriginalMedia(
  document: NodeFlowDocument,
  playlistId: string,
): NodeFlowPlaylistOriginalMedia[] {
  const playlistNode = playlistNodeOf(document, playlistId);
  if (!playlistNode) return [];
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const seen = new Set<string>();
  const media: NodeFlowPlaylistOriginalMedia[] = [];
  for (const clip of playlistNode.playlist.clips) {
    if (seen.has(clip.nodeId)) continue;
    const node = nodesById.get(clip.nodeId);
    if (!node) continue;
    if (node.type !== "video" || !node.media?.url) continue;
    seen.add(clip.nodeId);
    media.push({ nodeId: node.id, title: node.title.trim(), url: node.media.url });
  }
  return media;
}
