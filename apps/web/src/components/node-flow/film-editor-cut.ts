import type { NodeFlowDocument } from "@repo/shared";
import {
  buildNodeFlowTimeline,
  type NodeFlowTimelinePlan,
  type NodeFlowTimelineShotPlan,
  withNodeFlowTimeline,
} from "@/lib/node-flow-timeline";

export type Shot = NodeFlowTimelineShotPlan;
export type Commit = (
  update: (current: NodeFlowDocument) => NodeFlowDocument,
  group?: string,
) => boolean;
export type Trim = { nodeId: string; trimStart: number; trimEnd: number; edge: "start" | "end" };

export function filmCut(plan: NodeFlowTimelinePlan, subtitles = true) {
  const shots = plan.shots
    .filter((shot) => shot.mediaUrl && shot.duration > 0)
    .map((shot) => (subtitles ? shot : { ...shot, narration: "" }));
  return { ...plan, shots, totalSeconds: shots.reduce((sum, shot) => sum + shot.duration, 0) };
}
export function clock(seconds: number, precise = false) {
  const ticks = Math.round(Math.max(0, seconds) * 100);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    pad(Math.floor(ticks / 6000)) +
    ":" +
    pad(Math.floor(ticks / 100) % 60) +
    (precise ? `.${pad(ticks % 100)}` : "")
  );
}
const MAX_STRIP_FRAMES = 60;

export function stripFrames(width: number, height: number, aspect: number, duration: number) {
  const cell = height * Math.min(16 / 9, Math.max(9 / 16, aspect || 16 / 9));
  const count = Math.max(1, Math.ceil(width / cell));
  const samples = Math.min(MAX_STRIP_FRAMES, count);
  const firstCell = (sample: number) => Math.ceil((sample * count) / samples);
  const times = Array.from({ length: samples }, (_, i) => {
    const left = firstCell(i) * cell;
    const right = Math.min(width, firstCell(i + 1) * cell);
    return ((left + right) / 2 / width) * duration;
  });
  return { width: cell, count, times, firstCell };
}
export function frameAt(shots: Shot[], time: number) {
  let start = 0;
  for (const [index, shot] of shots.entries()) {
    if (time < start + shot.duration || index === shots.length - 1)
      return { shot, index, start, offset: Math.min(shot.duration, Math.max(0, time - start)) };
    start += shot.duration;
  }
  return null;
}
export function startOf(shots: Shot[], id: string) {
  let start = 0;
  for (const shot of shots) {
    if (shot.nodeId === id) return start;
    start += shot.duration;
  }
  return start;
}
export function trimBy(shot: Shot, edge: Trim["edge"], delta: number): Trim {
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const { trimStart, trimEnd, nodeId } = shot;
  return {
    nodeId,
    edge,
    trimStart:
      edge === "start" ? round(Math.max(0, Math.min(trimEnd - 0.2, trimStart + delta))) : trimStart,
    trimEnd:
      edge === "end"
        ? round(
            Math.min(
              Math.max(shot.sourceDuration, trimEnd),
              Math.max(trimStart + 0.2, trimEnd + delta),
            ),
          )
        : trimEnd,
  };
}
export function reorder(document: NodeFlowDocument, id: string, targetId: string) {
  const plan = buildNodeFlowTimeline(document);
  const from = plan.shots.findIndex((shot) => shot.nodeId === id);
  const to = plan.shots.findIndex((shot) => shot.nodeId === targetId);
  if (from === to || from < 0 || to < 0) return document;
  const [moved] = plan.shots.splice(from, 1);
  if (!moved) return document;
  plan.shots.splice(to, 0, moved);
  return withNodeFlowTimeline(document, plan);
}
