import {
  canonicalFlowValue,
  type NodeFlowAudioDraft,
  type NodeFlowAudioInput,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowTimeline,
  type RequestFilmAudioAction,
  resolveNodeFlowAudioRequest,
} from "@repo/shared";
import { z } from "zod";
import {
  applyFilmAudio,
  type FilmAudioRequest,
  type FilmAudioTitles,
  type FlowFilmOutcome,
} from "./flow-agent-film";
import { removeNodeFlowSelectionPruned } from "./node-flow-editor-actions";
import { normalizeNodeFlowTimeline, setNodeFlowTimelineCaptions } from "./node-flow-timeline";

const VOICE_CONCURRENCY = 3;
const METADATA_TIMEOUT_MS = 8_000;

export type FilmValues = FilmAudioRequest & { captions: boolean };

export function filmValues(document: NodeFlowDocument, action: RequestFilmAudioAction): FilmValues {
  return {
    ...(action.voice && { voice: action.voice }),
    lines: action.lines,
    ...(action.music && { music: action.music }),
    captions: document.timeline?.captions !== false,
  };
}

export function applyFilmValues(
  document: NodeFlowDocument,
  values: FilmValues,
  titles: FilmAudioTitles,
): FlowFilmOutcome<{ document: NodeFlowDocument; nodeIds: string[] }> {
  const applied = applyFilmAudio(document, values, titles);
  if ("error" in applied || values.lines.length === 0) return applied;
  return { ...applied, document: setNodeFlowTimelineCaptions(applied.document, values.captions) };
}

export interface FilmAudioAsset {
  id: string;
  url: string;
  duration?: number;
}

export interface FilmAudioItem {
  nodeId: string;
  clipId: string | null;
  kind: "voice" | "music";
  title: string;
  text: string;
  microUsd: number | null;
  state: "queued" | "active" | "done" | "failed" | "stopped" | "detached";
  audio?: NodeFlowAudioDraft;
  input?: NodeFlowAudioInput;
  signature?: string;
  asset?: FilmAudioAsset;
  code?: string;
  uncharged?: boolean;
}

export function filmItemKey({ kind, clipId, nodeId }: FilmAudioItem) {
  return kind === "music" ? "music" : `voice:${clipId ?? nodeId}`;
}

export function filmAudioItems(
  document: NodeFlowDocument,
  nodeIds: readonly string[],
  billingEnabled: boolean,
): FilmAudioItem[] {
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const clips = new Map(
    document.timeline?.shots.map((shot) => [shot.voiceoverNodeId, shot.nodeId]),
  );
  return nodeIds.flatMap((nodeId): FilmAudioItem[] => {
    const node = nodes.get(nodeId);
    if (node?.type !== "audio") return [];
    const clipId = clips.get(nodeId) ?? null;
    const request = requestOf(document, node, billingEnabled);
    const { approvedMicroUsd: _price, ...payload } = request?.input ?? {};
    const music = document.timeline?.audio?.musicNodeId === nodeId;
    return [
      {
        nodeId,
        clipId,
        kind: node.draft.audio?.mode === "music" ? "music" : "voice",
        title: nodes.get(clipId ?? "")?.title || node.title,
        text: node.draft.prompt.trim(),
        microUsd: billingEnabled ? (request?.microUsd ?? null) : null,
        state: "queued",
        audio: node.draft.audio,
        input: request?.input,
        signature: canonicalFlowValue([payload, clipId, music]),
      },
    ];
  });
}

export function matchesFilmItem(document: NodeFlowDocument, item: FilmAudioItem) {
  const [current] = filmAudioItems(document, [item.nodeId], true);
  return !!current && !!item.signature && current.signature === item.signature;
}

export function matchesFilmApproval(
  document: NodeFlowDocument,
  item: FilmAudioItem,
  billingEnabled: boolean,
) {
  const [current] = filmAudioItems(document, [item.nodeId], billingEnabled);
  return matchesFilmItem(document, item) && current?.microUsd === item.microUsd;
}

export function filmItemValues(items: readonly FilmAudioItem[], captions: boolean): FilmValues {
  const values: FilmValues = { lines: [], captions };
  for (const { audio, clipId, text } of items) {
    if (audio?.mode === "voice" && clipId) {
      const { mode: _mode, ...voice } = audio;
      values.voice = voice;
      values.lines = [...values.lines, { nodeId: clipId, text }];
    } else if (audio?.mode === "music") {
      const { mode: _mode, ...music } = audio;
      values.music = { ...music, description: text };
    }
  }
  return values;
}

function requestOf(document: NodeFlowDocument, node: NodeFlowNode, billingEnabled: boolean) {
  try {
    return resolveNodeFlowAudioRequest(document, node, billingEnabled);
  } catch {
    return undefined;
  }
}

export function sumFilmAudio(items: readonly Pick<FilmAudioItem, "microUsd">[]): number | null {
  return items.reduce<number | null>(
    (total, { microUsd }) => (total === null || microUsd === null ? null : total + microUsd),
    0,
  );
}

const MAX_MARKS = 300;
const marksSchema = z.record(z.string(), z.string().nullable());

export function filmMediaMarks(ownerId: string | undefined, projectId: string) {
  const key = `flow-film-media:${JSON.stringify([ownerId, projectId])}`;
  const read = () => {
    try {
      const saved = marksSchema.safeParse(JSON.parse(window.localStorage.getItem(key) ?? "{}"));
      return saved.success ? saved.data : {};
    } catch {
      return {};
    }
  };
  return {
    save(document: NodeFlowDocument, nodeIds: readonly string[]) {
      const media = new Map(document.nodes.map((node) => [node.id, node.media?.id ?? null]));
      const marks = Object.entries(read()).filter(([id]) => !nodeIds.includes(id));
      for (const id of nodeIds) marks.push([id, media.get(id) ?? null]);
      try {
        window.localStorage.setItem(
          key,
          JSON.stringify(Object.fromEntries(marks.slice(-MAX_MARKS))),
        );
      } catch {
        return;
      }
    },
    renewed(document: NodeFlowDocument, nodeId: string) {
      const media = document.nodes.find((node) => node.id === nodeId)?.media?.id;
      const mark = read()[nodeId];
      return !!media && mark !== undefined && mark !== media;
    },
  };
}

const AUDIO_CHARGE_UNKNOWN = new Set(["AUDIO_SUBMIT_UNKNOWN"]);

export function describeFilmFailure(error: unknown): Pick<FilmAudioItem, "code" | "uncharged"> {
  const { status, code } = (error ?? {}) as { status?: unknown; code?: unknown };
  const known = typeof code === "string" ? code : undefined;
  const answered = typeof status === "number" && status > 0 && status !== 408;
  return {
    ...(known && { code: known }),
    uncharged: answered && (status < 500 || !!known) && !(known && AUDIO_CHARGE_UNKNOWN.has(known)),
  };
}

export async function runFilmAudio(
  items: readonly FilmAudioItem[],
  {
    signal,
    generate,
    onChange,
  }: {
    signal: AbortSignal;
    generate: (item: FilmAudioItem) => Promise<Partial<FilmAudioItem> | undefined>;
    onChange: (items: FilmAudioItem[]) => void;
  },
): Promise<FilmAudioItem[]> {
  let current = items.map((item): FilmAudioItem => ({ ...item, state: "queued" }));
  let broke: Pick<FilmAudioItem, "code" | "uncharged"> | null = null;
  const update = (nodeId: string, patch: Partial<FilmAudioItem>) => {
    current = current.map((item) => (item.nodeId === nodeId ? { ...item, ...patch } : item));
    onChange(current);
  };
  const work = async (item: FilmAudioItem) => {
    if (signal.aborted) return update(item.nodeId, { state: "stopped" });
    if (broke) return update(item.nodeId, { state: "failed", ...broke });
    update(item.nodeId, { state: "active", code: undefined, uncharged: undefined });
    try {
      update(item.nodeId, { state: "done", ...(await generate(item)) });
    } catch (error) {
      if (signal.aborted) return update(item.nodeId, { state: "stopped" });
      const failure = describeFilmFailure(error);
      if (failure.code === "INSUFFICIENT_BALANCE") broke = failure;
      update(item.nodeId, { state: "failed", ...failure });
    }
  };
  const voices = current.filter(({ kind }) => kind === "voice");
  const speak = async () => {
    for (let item = voices.shift(); item; item = voices.shift()) await work(item);
  };
  await Promise.all([
    ...current.filter(({ kind }) => kind === "music").map(work),
    ...Array.from({ length: VOICE_CONCURRENCY }, speak),
  ]);
  return current;
}

export function revertFilmAudio(
  document: NodeFlowDocument,
  before: NodeFlowDocument,
  nodeIds: readonly string[],
): NodeFlowDocument {
  const touched = new Set(nodeIds);
  const original = new Map(before.nodes.map((node) => [node.id, node]));
  const nodes = document.nodes.map((node) => {
    const old = touched.has(node.id) ? original.get(node.id) : undefined;
    return old ? { ...node, draft: old.draft, title: old.title } : node;
  });
  let { timeline } = document;
  if (timeline) {
    const shots = new Map(before.timeline?.shots.map((shot) => [shot.nodeId, shot]));
    const { captions: _captions, audio, ...rest } = timeline;
    const restored: NodeFlowTimeline = {
      ...rest,
      shots: timeline.shots.map((shot) => {
        if (!shot.voiceoverNodeId || !touched.has(shot.voiceoverNodeId)) return shot;
        const { narration: _text, voiceoverNodeId: _voice, ...kept } = shot;
        const { narration, voiceoverNodeId, voiceoverUrl, voiceoverName } =
          shots.get(shot.nodeId) ?? {};
        return {
          ...kept,
          ...(narration && { narration }),
          ...(voiceoverNodeId && { voiceoverNodeId }),
          ...(voiceoverUrl && { voiceoverUrl }),
          ...(voiceoverName && { voiceoverName }),
        };
      }),
    };
    if (before.timeline?.captions !== undefined) restored.captions = before.timeline.captions;
    const soundtrack =
      audio?.musicNodeId && touched.has(audio.musicNodeId) ? before.timeline?.audio : audio;
    if (soundtrack) restored.audio = soundtrack;
    timeline = restored;
  }
  const created = nodeIds.filter((id) => !original.has(id));
  const reverted = removeNodeFlowSelectionPruned(
    { ...document, nodes, ...(timeline && { timeline }) },
    created,
    [],
  );
  if (before.timeline) return reverted;
  const { timeline: left, ...rest } = reverted;
  const untouched = normalizeNodeFlowTimeline(rest);
  return canonicalFlowValue(left) === canonicalFlowValue(untouched.timeline) ? rest : reverted;
}

export function readFilmAudioSeconds(url: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const audio = window.document.createElement("audio");
    const finish = (seconds?: number) => {
      clearTimeout(timer);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      resolve(seconds);
    };
    const timer = setTimeout(finish, METADATA_TIMEOUT_MS);
    audio.preload = "metadata";
    audio.onloadedmetadata = () =>
      finish(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : undefined);
    audio.onerror = () => finish();
    audio.src = url;
  });
}
