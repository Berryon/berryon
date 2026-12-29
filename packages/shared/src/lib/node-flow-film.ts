import type { NodeFlowDocument, NodeFlowNode } from "../schemas/node-flow";
import { getNodeFlowRun } from "./node-flow-input";

export const NODE_FLOW_DEFAULT_CLIP_SECONDS = 5;
export const FILM_VOICE_LEAD_SECONDS = 0.2;
export const FILM_VOICE_PADDING_SECONDS = FILM_VOICE_LEAD_SECONDS + 0.15;

const positive = (value: number | undefined): value is number =>
  value !== undefined && Number.isFinite(value) && value > 0;

export function getNodeFlowClipSeconds(document: NodeFlowDocument, node: NodeFlowNode): number {
  if (positive(node.media?.duration)) return node.media.duration;
  const run = getNodeFlowRun(document, node.id);
  const generated = run?.request.kind === "video" ? run.request.input.duration : undefined;
  if (positive(generated)) return generated;
  const drafted = node.draft.video?.duration;
  return positive(drafted) ? drafted : NODE_FLOW_DEFAULT_CLIP_SECONDS;
}

type VoiceFitScope =
  | { shotIds: ReadonlySet<string> }
  | { snapshot: NodeFlowDocument; voiceIds: ReadonlySet<string> };

export function fitFilmToVoices(
  document: NodeFlowDocument,
  scope?: VoiceFitScope,
): NodeFlowDocument {
  if (!document.timeline) return document;
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  let changed = false;
  const shots = document.timeline.shots.map((shot) => {
    if (scope && "shotIds" in scope && !scope.shotIds.has(shot.nodeId)) return shot;
    if (scope && "voiceIds" in scope) {
      if (!shot.voiceoverNodeId || !scope.voiceIds.has(shot.voiceoverNodeId)) return shot;
      const original = scope.snapshot.timeline?.shots.find((s) => s.nodeId === shot.nodeId);
      if (
        !original ||
        original.voiceoverNodeId !== shot.voiceoverNodeId ||
        original.trimStart !== shot.trimStart ||
        original.trimEnd !== shot.trimEnd
      )
        return shot;
    }
    const clip = nodes.get(shot.nodeId);
    const voice = shot.voiceoverNodeId ? nodes.get(shot.voiceoverNodeId)?.media?.duration : 0;
    if (!clip || !positive(voice)) return shot;
    const source = getNodeFlowClipSeconds(document, clip);
    const start = Math.min(shot.trimStart ?? 0, source);
    const end = Math.min(shot.trimEnd ?? source, source);
    const needed = Math.min(source, voice + FILM_VOICE_PADDING_SECONDS);
    if (end - start >= needed) return shot;
    changed = true;
    const trimEnd = Math.min(source, start + needed);
    return { ...shot, trimStart: Math.max(0, trimEnd - needed), trimEnd };
  });
  return changed ? { ...document, timeline: { ...document.timeline, shots } } : document;
}
