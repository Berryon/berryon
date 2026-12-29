import {
  FILM_VOICE_LEAD_SECONDS,
  FILM_VOICE_PADDING_SECONDS,
  type FlowAgentFilm,
  type FlowRunView,
  isFlowAudio,
  type NodeFlowDocument,
} from "@repo/shared";
import { buildNodeFlowTimeline } from "./node-flow-timeline";
import { nodeFlowVoiceGender } from "./node-flow-voices";

const HAN_SECONDS = 0.22;
const WORD_SECONDS = 0.36;
const PAUSE_SECONDS = 0.2;

export function formatFilmCost(microUsd: number): string {
  const dollars = (Math.ceil(microUsd / 100) / 10_000).toFixed(4);
  return `$${dollars.replace(/(\.\d{2,}?)0+$/, "$1")}`;
}

export function estimateSpeechSeconds(text: string, speed = 1): number {
  const wide = text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length ?? 0;
  const words = text.match(/[\p{Script=Latin}\p{Script=Cyrillic}\p{N}'’]+/gu)?.length ?? 0;
  const pauses = text.match(/[,.!?;:，。！？；：、…—]+/gu)?.length ?? 0;
  const spoken = wide * HAN_SECONDS + words * WORD_SECONDS + pauses * PAUSE_SECONDS;
  return text.trim() ? Math.max(0.5, spoken / speed) : 0;
}

export function estimateFilmSeconds(
  document: NodeFlowDocument,
  lines: readonly { nodeId: string; text: string }[],
  speed = 1,
): number {
  const spoken = new Map(lines.map(({ nodeId, text }) => [nodeId, text]));
  return buildNodeFlowTimeline(document).shots.reduce((total, shot) => {
    const text = spoken.get(shot.nodeId);
    const needed = text ? estimateSpeechSeconds(text, speed) + FILM_VOICE_PADDING_SECONDS : 0;
    return total + Math.max(shot.duration, Math.min(shot.sourceDuration, needed));
  }, 0);
}

export interface FilmSummary {
  seconds: number;
  sourceSeconds: number;
  clips: number;
  voiceId: string | null;
  lines: number;
  music: string | null;
  hasMusic: boolean;
  ducked: boolean;
  musicVolume: number;
  captions: boolean | null;
  overrun: FilmOverrun[];
}

export interface FilmOverrun {
  nodeId: string;
  title: string;
  wholeClip: boolean;
}

export function summarizeFilm(document: NodeFlowDocument): FilmSummary {
  const plan = buildNodeFlowTimeline(document);
  const shots = plan.shots.filter((shot) => shot.mediaUrl);
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const spoken = shots.filter((shot) => shot.voiceoverUrl);
  const voice = spoken
    .map((shot) => nodes.get(shot.voiceoverNodeId ?? "")?.draft.audio)
    .find((draft) => draft?.mode === "voice");
  const { audio } = plan;
  return {
    seconds: shots.reduce((total, shot) => total + shot.duration, 0),
    sourceSeconds: shots.reduce((total, shot) => total + shot.sourceDuration, 0),
    clips: shots.length,
    voiceId: voice?.mode === "voice" ? voice.voiceId : null,
    lines: spoken.length,
    hasMusic: !!audio.musicUrl || audio.musicTrack !== "none",
    music: nodes.get(audio.musicNodeId ?? "")?.draft.prompt.trim() || audio.musicName,
    ducked: audio.duckMusic,
    musicVolume: audio.musicVolume,
    captions: shots.some((shot) => shot.narration) ? plan.captions !== false : null,
    overrun: spoken.flatMap(({ nodeId, title, voiceoverNodeId, duration, sourceDuration }) => {
      const seconds = nodes.get(voiceoverNodeId ?? "")?.media?.duration ?? 0;
      const over = (room: number) => seconds + FILM_VOICE_LEAD_SECONDS > room + 0.05;
      return over(duration) ? [{ nodeId, title, wholeClip: over(sourceDuration) }] : [];
    }),
  };
}

export type FilmSuggestion =
  | "faster"
  | "male"
  | "female"
  | "voice"
  | "captionsOff"
  | "captionsOn"
  | "music";

export function filmSuggestions(film: FilmSummary): FilmSuggestion[] {
  let voice: FilmSuggestion = "voice";
  if (film.lines > 0)
    voice = film.voiceId && nodeFlowVoiceGender(film.voiceId) === "male" ? "female" : "male";
  if (film.captions === null) return film.hasMusic ? ["faster", voice] : ["faster", voice, "music"];
  return ["faster", voice, film.captions ? "captionsOff" : "captionsOn"];
}

export type FilmChangeKind =
  | "added"
  | "removed"
  | "order"
  | "trim"
  | "narration"
  | "voiceRemoved"
  | "captionsOn"
  | "captionsOff"
  | "cut"
  | "fade"
  | "musicRemoved"
  | "musicVolume"
  | "shotVolume"
  | "duckOn"
  | "duckOff";

export interface FilmChange {
  kind: FilmChangeKind;
  nodeId?: string;
  from?: { start: number; end: number } | number;
  to?: { start: number; end: number } | number;
}

const differs = (a: number, b: number) => Math.abs(a - b) >= 0.05;

export function filmChanges(before: FlowAgentFilm | undefined, after: FlowAgentFilm): FilmChange[] {
  if (!before) return after.shots.map(({ nodeId }) => ({ kind: "added", nodeId }));
  const changes: FilmChange[] = [];
  const old = new Map(before.shots.map((shot) => [shot.nodeId, shot]));
  const kept = new Set(after.shots.map(({ nodeId }) => nodeId));
  for (const { nodeId } of before.shots)
    if (!kept.has(nodeId)) changes.push({ kind: "removed", nodeId });
  for (const shot of after.shots) {
    const { nodeId } = shot;
    const previous = old.get(nodeId);
    if (!previous) {
      changes.push({ kind: "added", nodeId });
      continue;
    }
    const from = { start: previous.trimStart, end: previous.trimEnd };
    const to = { start: shot.trimStart, end: shot.trimEnd };
    if (differs(from.end - from.start, to.end - to.start))
      changes.push({ kind: "trim", nodeId, from: from.end - from.start, to: to.end - to.start });
    else if (differs(from.start, to.start)) changes.push({ kind: "trim", nodeId, from, to });
    if ((previous.narration ?? "") !== (shot.narration ?? ""))
      changes.push({ kind: "narration", nodeId });
    const spoken = (item: typeof shot) => !!item.voicePending || item.voiceSeconds !== undefined;
    if (spoken(previous) && !spoken(shot)) changes.push({ kind: "voiceRemoved", nodeId });
  }
  const order = (film: FlowAgentFilm) =>
    film.shots.filter(({ nodeId }) => kept.has(nodeId) && old.has(nodeId)).map((s) => s.nodeId);
  if (order(before).join("\n") !== order(after).join("\n")) changes.push({ kind: "order" });
  if (before.captions !== after.captions)
    changes.push({ kind: after.captions ? "captionsOn" : "captionsOff" });
  if (before.transition !== after.transition) changes.push({ kind: after.transition });
  if (before.music && !after.music) changes.push({ kind: "musicRemoved" });
  if (before.musicVolume !== after.musicVolume)
    changes.push({ kind: "musicVolume", from: before.musicVolume, to: after.musicVolume });
  if (before.shotAudioVolume !== after.shotAudioVolume)
    changes.push({ kind: "shotVolume", from: before.shotAudioVolume, to: after.shotAudioVolume });
  if (before.duckMusic !== after.duckMusic)
    changes.push({ kind: after.duckMusic ? "duckOn" : "duckOff" });
  return changes;
}

export function filmSeconds(film: FlowAgentFilm | undefined) {
  return film?.shots.reduce((total, shot) => total + shot.trimEnd - shot.trimStart, 0) ?? 0;
}

export function isFilmRun(run: Pick<FlowRunView, "steps">, document: NodeFlowDocument) {
  const audio = new Set(document.nodes.filter(({ type }) => type === "audio").map(({ id }) => id));
  return run.steps.some(({ nodeId, receipt }) => isFlowAudio(receipt) || audio.has(nodeId));
}
