import type { NodeFlowDocument, NodeFlowFilmComment, NodeFlowFilmLive } from "@repo/shared";
import type { AudioPeaks } from "./audio-peaks";
import {
  alignFilmLines,
  followPerformance,
  replaceFilmLine,
  unfollowPerformance,
} from "./node-flow-film-lines";
import {
  buildNodeFlowTimeline,
  type NodeFlowTimelinePlan,
  type NodeFlowTimelineShotPlan,
  withNodeFlowTimeline,
} from "./node-flow-timeline";

export const FILM_FLOAT_LANES = 4;
export const FILM_FLOAT_SECONDS = 5.2;
const LANE_GAP_SECONDS = 2.2;
const FIRST_MARK = 0xe000;
const MARKS = /([\ue000-\uf8ff])/;

export interface FilmClipClock {
  toClip: (at: number) => number;
  toScript: (seconds: number) => number;
}

export interface FilmLiveItem extends NodeFlowFilmComment {
  time: number;
  lane: number;
}

export interface FilmLiveTrack {
  host: string;
  note: string;
  viewers: string;
  avatarUrl: string | null;
  items: FilmLiveItem[];
  captions: FilmCaption[];
}

export interface FilmCaption {
  start: number;
  end: number;
  text: string;
  translation?: string;
}

export function filmCaptionAt(track: FilmLiveTrack, seconds: number): FilmCaption | undefined {
  return track.captions.findLast(({ start, end }) => seconds >= start && seconds < end);
}

export function filmClipClock(
  shot: NodeFlowTimelineShotPlan,
  peaks: AudioPeaks | undefined,
): FilmClipClock {
  const spoken = alignFilmLines(shot.lines ?? [], peaks);
  return {
    toClip: (at) => followPerformance(at, spoken, shot.sourceDuration),
    toScript: (seconds) => unfollowPerformance(seconds, spoken, shot.sourceDuration),
  };
}

export function filmSpeechUrls(plan: NodeFlowTimelinePlan): string[] {
  if (!plan.live?.enabled) return [];
  return plan.shots.flatMap((shot) => (shot.mediaUrl && shot.lines?.length ? [shot.mediaUrl] : []));
}

export function planFilmLive(
  plan: NodeFlowTimelinePlan,
  peaks: ReadonlyMap<string, AudioPeaks>,
): FilmLiveTrack | null {
  const { live } = plan;
  if (!live?.enabled) return null;
  const items: FilmLiveItem[] = [];
  const captions: FilmLiveTrack["captions"] = [];
  let shotStart = 0;
  for (const shot of plan.shots) {
    const offset = shotStart - shot.trimStart;
    const shotEnd = shotStart + shot.duration;
    const spoken = alignFilmLines(
      shot.lines ?? [],
      peaks.get(shot.mediaUrl ?? ""),
      shot.translations,
    );
    if (plan.captions !== false && !shot.narration)
      for (const phrase of spoken) {
        const start = Math.max(shotStart, phrase.start + offset);
        const end = Math.min(shotEnd, phrase.end + offset);
        if (end > start)
          captions.push({
            start,
            end,
            text: phrase.text,
            ...(phrase.translation && { translation: phrase.translation }),
          });
      }
    for (const comment of shot.comments ?? []) {
      if (comment.at < shot.trimStart || comment.at >= shot.trimEnd) continue;
      const time = followPerformance(comment.at, spoken, shot.sourceDuration) + offset;
      const latest = Math.max(shotStart, shotEnd - 0.1);
      items.push({ ...comment, time: Math.min(latest, Math.max(shotStart, time)), lane: 0 });
    }
    shotStart = shotEnd;
  }
  items.sort((a, b) => a.time - b.time);
  const free = new Array<number>(FILM_FLOAT_LANES).fill(Number.NEGATIVE_INFINITY);
  for (const item of items) {
    if (item.kind !== "float") continue;
    const open = free.findIndex((time) => time <= item.time);
    item.lane = open >= 0 ? open : free.indexOf(Math.min(...free));
    free[item.lane] = item.time + LANE_GAP_SECONDS;
  }
  return {
    host: live.host,
    note: live.note ?? "",
    viewers: live.viewers ?? "",
    avatarUrl: live.avatarUrl,
    items,
    captions,
  };
}

export function setFilmLive(
  document: NodeFlowDocument,
  patch: Partial<NodeFlowFilmLive>,
): NodeFlowDocument {
  const plan = buildNodeFlowTimeline(document);
  const live = { enabled: true, host: "", avatarUrl: null, ...plan.live, ...patch };
  return withNodeFlowTimeline(document, { ...plan, live });
}

export function setFilmComments(
  document: NodeFlowDocument,
  nodeId: string,
  comments: readonly NodeFlowFilmComment[],
): NodeFlowDocument {
  const plan = buildNodeFlowTimeline(document);
  const shots = plan.shots.map((shot) =>
    shot.nodeId === nodeId
      ? { ...shot, comments: [...comments].sort((a, b) => a.at - b.at) }
      : shot,
  );
  return withNodeFlowTimeline(document, { ...plan, shots });
}

export function setFilmLine(
  document: NodeFlowDocument,
  nodeId: string,
  index: number,
  text: string,
): NodeFlowDocument {
  const node = document.nodes.find((item) => item.id === nodeId);
  if (!node) return document;
  const prompt = replaceFilmLine(node.draft.prompt, index, text);
  if (prompt === node.draft.prompt) return document;
  const { promptParts: _parts, ...draft } = node.draft;
  const promptParts = node.draft.promptParts?.some((part) => part.type !== "text")
    ? replaceInParts(node.draft.promptParts, index, text)
    : undefined;
  const next = { ...node, draft: { ...draft, prompt, ...(promptParts && { promptParts }) } };
  const edited = {
    ...document,
    nodes: document.nodes.map((item) => (item === node ? next : item)),
  };
  const plan = buildNodeFlowTimeline(document);
  if (!plan.shots.some((shot) => shot.nodeId === nodeId && shot.translations?.[index]))
    return edited;
  const shots = plan.shots.map((shot) =>
    shot.nodeId === nodeId
      ? { ...shot, translations: shot.translations?.map((item, n) => (n === index ? "" : item)) }
      : shot,
  );
  return withNodeFlowTimeline(edited, { ...plan, shots });
}

function replaceInParts(
  parts: NonNullable<NodeFlowDocument["nodes"][number]["draft"]["promptParts"]>,
  index: number,
  text: string,
) {
  const mark = (position: number) => String.fromCharCode(FIRST_MARK + position);
  const marked = parts
    .map((part, position) => (part.type === "text" ? part.text : mark(position)))
    .join("");
  const pieces = replaceFilmLine(marked, index, text).split(MARKS);
  return pieces.flatMap((piece) => {
    const reference = parts[piece.charCodeAt(0) - FIRST_MARK];
    if (reference && piece.length === 1) return [reference];
    return piece ? [{ type: "text" as const, text: piece }] : [];
  });
}
