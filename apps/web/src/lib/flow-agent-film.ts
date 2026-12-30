import {
  type FlowAgentFilm,
  type FlowFilmEdit,
  fitFilmToVoices,
  getFlowAgentFilmRevision,
  isNodeFlowVoiceAvailable,
  MAX_FILM_SHOTS,
  type NodeFlowAudioDraft,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowTimelineShot,
  type NodeFlowVoice,
  type RequestFilmAudioAction,
  resolveNodeFlowAudioRequest,
} from "@repo/shared";
import { createNodeFlowNode, getNodeFlowNodeSize } from "./node-flow";
import { setFilmComments, setFilmLive } from "./node-flow-film-live";
import { findFreeNodeFlowPosition, NODE_FLOW_GAP } from "./node-flow-placement";
import {
  buildNodeFlowTimeline,
  type NodeFlowTimelineShotPlan,
  normalizeNodeFlowTimeline,
  setNodeFlowTimelineAudio,
  setNodeFlowTimelineCaptions,
  setNodeFlowTimelineTransition,
  updateNodeFlowTimelineShot,
  withNodeFlowTimeline,
} from "./node-flow-timeline";

const MAX_CANVAS_NODES = 200;
const MAX_NARRATION = 300;

export type FlowFilmOutcome<T> = T | { error: string };

export type FilmAudioRequest = Pick<RequestFilmAudioAction, "voice" | "lines" | "music">;

export interface FilmAudioTitles {
  voice: (shot: string) => string;
  music: string;
}

export function usedVoice(document: NodeFlowDocument): NodeFlowVoice | undefined {
  const bound = new Set(document.timeline?.shots.map((shot) => shot.voiceoverNodeId));
  for (const node of document.nodes) {
    const draft = node.draft.audio;
    if (!bound.has(node.id) || draft?.mode !== "voice") continue;
    const { mode: _mode, ...voice } = draft;
    return voice;
  }
}

export function snapshotFlowFilm(
  document: NodeFlowDocument,
  selectedNodeId?: string,
): FlowAgentFilm | undefined {
  const plan = buildNodeFlowTimeline(document);
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const shots = plan.shots.filter((shot) => shot.mediaUrl).slice(0, MAX_FILM_SHOTS);
  if (shots.length === 0) return;
  const { audio } = plan;
  const musicNode = audio.musicNodeId ? nodes.get(audio.musicNodeId) : undefined;
  const music =
    musicNode?.draft.prompt.trim() ||
    audio.musicName ||
    (audio.musicTrack === "none" ? undefined : audio.musicTrack);
  const voice = usedVoice(document);
  return {
    revision: getFlowAgentFilmRevision(document),
    shots: shots.map((shot) => {
      const media = shot.voiceoverNodeId ? nodes.get(shot.voiceoverNodeId)?.media : undefined;
      return {
        nodeId: shot.nodeId,
        trimStart: shot.trimStart,
        trimEnd: shot.trimEnd,
        sourceSeconds: shot.sourceDuration,
        ...(shot.narration && { narration: shot.narration }),
        ...(media?.duration && { voiceSeconds: media.duration }),
        ...(shot.voiceoverNodeId && !media && { voicePending: true }),
        ...(shot.comments?.length && { comments: [...shot.comments] }),
      };
    }),
    transition: plan.transition,
    captions: plan.captions !== false,
    ...(document.timeline?.live && { live: document.timeline.live }),
    ...(music && { music: music.slice(0, 1_000) }),
    musicVolume: audio.musicVolume,
    shotAudioVolume: audio.shotAudioVolume,
    duckMusic: audio.duckMusic,
    ...(voice && { voice }),
    ...(shots.some((shot) => shot.nodeId === selectedNodeId) && { selectedNodeId }),
  };
}

function filmChanged(document: NodeFlowDocument, revision: string) {
  return getFlowAgentFilmRevision(document) !== revision
    ? { error: "The user changed the film after you read it. Nothing was applied." }
    : null;
}

function keepUnfinished(
  before: readonly NodeFlowTimelineShotPlan[],
  edited: readonly NodeFlowTimelineShotPlan[],
): NodeFlowTimelineShotPlan[] {
  const next = [...edited];
  for (const [index, shot] of before.entries()) {
    if (shot.mediaUrl) continue;
    const earlier = before.slice(0, index).map((item) => item.nodeId);
    const anchor = next.findLastIndex((item) => earlier.includes(item.nodeId));
    next.splice(anchor + 1, 0, shot);
  }
  return next;
}

export function applyFlowFilmEdit(
  document: NodeFlowDocument,
  edit: FlowFilmEdit,
  expectedRevision: string,
): FlowFilmOutcome<{ document: NodeFlowDocument }> {
  const changed = filmChanged(document, expectedRevision);
  if (changed) return changed;
  let next = document;
  const shotIds = new Set<string>();
  if (edit.shots) {
    const all = new Map(
      buildNodeFlowTimeline({ ...document, timeline: undefined }).shots.map((shot) => [
        shot.nodeId,
        shot,
      ]),
    );
    const plan = buildNodeFlowTimeline(document);
    const placed = new Map(plan.shots.map((shot) => [shot.nodeId, shot]));
    const ids = edit.shots.map((shot) => shot.nodeId);
    if (new Set(ids).size !== ids.length) return { error: "A clip can appear only once." };
    const shots = [];
    for (const { nodeId } of edit.shots) {
      const shot = placed.get(nodeId) ?? all.get(nodeId);
      if (!shot?.mediaUrl) return { error: "Only video nodes with a finished clip can be used." };
      shots.push(shot);
    }
    next = withNodeFlowTimeline(next, { ...plan, shots: keepUnfinished(plan.shots, shots) });
    for (const { nodeId, trimStart, trimEnd, narration, comments } of edit.shots) {
      if (comments) next = setFilmComments(next, nodeId, comments);
      const source = all.get(nodeId)?.sourceDuration ?? 0;
      const before = placed.get(nodeId);
      if (
        !before ||
        (trimStart !== undefined && trimStart !== before.trimStart) ||
        (trimEnd !== undefined && Math.min(trimEnd, source) !== before.trimEnd) ||
        (narration !== undefined && narration !== (before.narration ?? ""))
      )
        shotIds.add(nodeId);
      if (trimStart !== undefined && trimStart >= source)
        return { error: `A clip is only ${source.toFixed(1)} s long.` };
      if (trimStart !== undefined && trimEnd !== undefined && trimEnd <= trimStart)
        return { error: "trimEnd must be after trimStart." };
      next = updateNodeFlowTimelineShot(next, nodeId, {
        ...(trimStart !== undefined && { trimStart }),
        ...(trimEnd !== undefined && { trimEnd: Math.min(trimEnd, source) }),
        ...(narration !== undefined && { narration }),
      });
    }
  }
  if (edit.transition) next = setNodeFlowTimelineTransition(next, edit.transition);
  if (edit.live) next = setFilmLive(next, edit.live);
  if (edit.captions !== undefined) next = setNodeFlowTimelineCaptions(next, edit.captions);
  next = setNodeFlowTimelineAudio(next, {
    ...(edit.musicVolume !== undefined && { musicVolume: edit.musicVolume }),
    ...(edit.shotAudioVolume !== undefined && { shotAudioVolume: edit.shotAudioVolume }),
    ...(edit.duckMusic !== undefined && { duckMusic: edit.duckMusic }),
    ...(edit.removeMusic && {
      musicTrack: "none" as const,
      musicUrl: null,
      musicName: null,
      musicNodeId: null,
    }),
  });
  for (const nodeId of edit.removeVoice ?? [])
    next = updateNodeFlowTimelineShot(next, nodeId, { voiceoverNodeId: null });
  if (shotIds.size) next = fitFilmToVoices(next, { shotIds });
  if (next === document) return { error: "This edit changes nothing." };
  return { document: next };
}

export function applyFilmAudio(
  document: NodeFlowDocument,
  request: FilmAudioRequest,
  titles: FilmAudioTitles,
  createId: () => string = () => crypto.randomUUID(),
): FlowFilmOutcome<{ document: NodeFlowDocument; nodeIds: string[] }> {
  let next = normalizeNodeFlowTimeline(document);
  if (!next.timeline) return { error: "The film has no clips yet." };
  const { voice, lines, music } = request;
  if (lines.length === 0 && !music) return { error: "Nothing to generate." };
  if (lines.length > 0 && !(voice && isNodeFlowVoiceAvailable(voice)))
    return { error: "Choose an available voice." };
  const nodeIds: string[] = [];
  const nodes = new Map(next.nodes.map((node) => [node.id, node]));

  const shots: NodeFlowTimelineShot[] = [...next.timeline.shots];
  const put = (
    current: string | undefined,
    anchor: NodeFlowNode,
    title: string,
    prompt: string,
    audio: NodeFlowAudioDraft,
  ) => {
    const existing = current ? nodes.get(current) : undefined;
    const uses =
      shots.filter((shot) => shot.voiceoverNodeId === current).length +
      (next.timeline?.audio?.musicNodeId === current ? 1 : 0);
    const reusable =
      existing?.type === "audio" &&
      existing.draft.audio?.mode === audio.mode &&
      uses === 1 &&
      !nodeIds.includes(existing.id);
    const node = reusable
      ? { ...existing, draft: { ...existing.draft, prompt, audio } }
      : createNodeFlowNode("audio", { x: 0, y: 0 }, { id: createId(), title, prompt, audio });
    if (!reusable) {
      const size = getNodeFlowNodeSize(node);
      node.position = findFreeNodeFlowPosition([...nodes.values()], {
        ...size,
        x: anchor.position.x,
        y: anchor.position.y + getNodeFlowNodeSize(anchor).height + NODE_FLOW_GAP.y,
      });
    }
    nodes.set(node.id, node);
    nodeIds.push(node.id);
    return node.id;
  };

  for (const { nodeId, text } of lines) {
    const index = shots.findIndex((shot) => shot.nodeId === nodeId);
    const clip = nodes.get(nodeId);
    const line = text.trim();
    if (index < 0 || !clip) return { error: "A line belongs to a clip that is not in the film." };
    if (!line || line.length > MAX_NARRATION)
      return { error: `Each line needs 1 to ${MAX_NARRATION} characters.` };
    const { voiceoverUrl: _url, voiceoverName: _name, ...shot } = shots[index];
    const voiceoverNodeId = put(shot.voiceoverNodeId, clip, titles.voice(clip.title), line, {
      mode: "voice",
      ...(voice as NodeFlowVoice),
    });
    shots[index] = { ...shot, narration: line, voiceoverNodeId };
  }
  let audio = next.timeline.audio;
  if (music) {
    const { description, ...settings } = music;
    const first = nodes.get(shots[0].nodeId) as NodeFlowNode;
    const { musicUrl: _url, musicName: _name, ...rest } = audio ?? {};
    const musicNodeId = put(audio?.musicNodeId, first, titles.music, description, {
      mode: "music",
      ...settings,
    });
    audio = { ...rest, musicTrack: "none", musicNodeId };
  }
  if (nodes.size > MAX_CANVAS_NODES) return { error: "The canvas is full." };
  next = {
    ...next,
    nodes: [...nodes.values()],
    timeline: { ...next.timeline, shots, ...(audio && { audio }) },
  };
  return { document: next, nodeIds };
}

export function quoteFilmAudio(
  document: NodeFlowDocument,
  request: FilmAudioRequest,
  billingEnabled: boolean,
): number | null {
  const applied = applyFilmAudio(document, request, { voice: (shot) => shot, music: "" });
  if ("error" in applied) return null;
  try {
    return applied.nodeIds.reduce((total, id) => {
      const node = applied.document.nodes.find((item) => item.id === id) as NodeFlowNode;
      return total + resolveNodeFlowAudioRequest(applied.document, node, billingEnabled).microUsd;
    }, 0);
  } catch {
    return null;
  }
}
