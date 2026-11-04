import type { NodeFlowDocument } from "@repo/shared";
import { getNodeFlowRunLifecycle } from "./node-flow-run-lifecycle";
import {
  NODE_FLOW_MUSIC_DEFAULTS,
  type NodeFlowTimelinePlan,
  type NodeFlowTimelineShotPlan,
} from "./node-flow-timeline";

/**
 * D05 smart cut / single-clip exporter plan: one trimmed window of one video node expressed as the
 * plan shape the existing film exporter already consumes (`exportNodeFlowTimelineFilm`).
 *
 * Pure and local: no DOM, no provider calls. Used by the clip/trim dialog after a smart-cut segment
 * is chosen ("export this shot as a standalone clip") without touching the canvas document.
 */

const FALLBACK_SOURCE_DURATION = 5;

function sourceDurationOf(document: NodeFlowDocument, nodeId: string): number {
  const node = document.nodes.find((entry) => entry.id === nodeId);
  if (Number.isFinite(node?.media?.duration) && (node?.media?.duration ?? 0) > 0) {
    return node?.media?.duration as number;
  }
  const lifecycle = getNodeFlowRunLifecycle(document, nodeId);
  const run = lifecycle.run;
  if (run?.request.kind === "video") {
    const frozen = run.request.input.duration;
    if (typeof frozen === "number" && Number.isFinite(frozen) && frozen > 0) return frozen;
  }
  const draft = node?.draft.video?.duration;
  if (typeof draft === "number" && Number.isFinite(draft) && draft > 0) return draft;
  return FALLBACK_SOURCE_DURATION;
}

/**
 * Build a one-shot `NodeFlowTimelinePlan` for a trimmed window of an existing video node.
 *
 * Requires an existing video node with media. `trimStart` is clamped to ≥ 0 and `trimEnd` to the
 * usable source duration (frozen run duration → video draft duration → 5s). Returns null for
 * invalid nodes/windows (including `trimEnd <= trimStart`) or non-finite trims. The plan is
 * exporter-ready: hard cut, no narration/voiceover/storyboard metadata, no music.
 */
export function buildNodeFlowVideoClipPlan(
  document: NodeFlowDocument,
  nodeId: string,
  trimStart: number,
  trimEnd: number,
  title?: string,
): NodeFlowTimelinePlan | null {
  const node = document.nodes.find((entry) => entry.id === nodeId);
  if (!node) return null;
  if (node.type !== "video" || !node.media?.url) return null;
  if (!Number.isFinite(trimStart) || !Number.isFinite(trimEnd)) return null;

  const sourceDuration = sourceDurationOf(document, nodeId);
  const start = Math.max(0, trimStart);
  const end = Math.min(trimEnd, sourceDuration);
  if (!(end > start)) return null;

  const shot: NodeFlowTimelineShotPlan = {
    nodeId: node.id,
    title: title ?? node.title.trim(),
    mediaUrl: node.media.url,
    sourceDuration,
    trimStart: start,
    trimEnd: end,
    duration: end - start,
    status: getNodeFlowRunLifecycle(document, node.id).kind,
    narration: "",
    voiceoverUrl: null,
    voiceoverName: null,
    shotSize: null,
    dialogue: "",
  };
  return {
    shots: [shot],
    transition: "cut",
    totalSeconds: shot.duration,
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS },
  };
}
