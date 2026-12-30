import {
  type FlowAgentNodeSettings,
  type FlowAgentOperation,
  type FlowShotsResponse,
  getVideoModelConfig,
  isAvailableVideoModel,
  MAX_FLOW_CAST,
  MAX_FLOW_SHOTS,
  type NodeFlowCast,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowPromptPart,
  type NodeFlowShot,
  type NodeFlowShotTable,
} from "@repo/shared";
import { createNodeFlowNode, getNodeFlowNodeSize, isNodeFlowNodeLocked } from "./node-flow";
import {
  type ApplyFlowAgentOperationsOptions,
  applyFlowAgentOperationsToDocument,
  countFlowAgentInputs,
} from "./node-flow-agent-plan";
import { applyFlowAgentSettings, readFlowAgentSettings } from "./node-flow-agent-settings";
import { removeNodeFlowSelectionPruned } from "./node-flow-editor-actions";
import { createNodeFlowGroup } from "./node-flow-groups";
import { NODE_FLOW_GAP } from "./node-flow-placement";
import { getNodeFlowReferences, serializeNodeFlowPrompt } from "./node-flow-references";
import { normalizeNodeFlowTimeline, withoutNodeFlowTimelineShots } from "./node-flow-timeline";

export const SHOT_TABLE_VIDEO_MODEL = "muse-video-2";
const DEFAULT_SECONDS = 5;
const CAST_RATIO = "3:4";
const GROUP_LIMIT = 50;
const TABLE_WIDTH = 660;
const BLANK_LINE = "\n\n";

type CreateId = () => string;
type NewDraft = NonNullable<ApplyFlowAgentOperationsOptions["newDraft"]>;

export interface ShotTitles {
  image: (number: number) => string;
  video: (number: number) => string;
  imageGroup: string;
  videoGroup: string;
  castSheet: string;
  castReference: string;
  stillMotion: string;
  speech: (speaker: string, line: string) => string;
  silence: string;
}

export interface ShotMedia {
  nodeId: string;
  url: string | null;
  state: "empty" | "running" | "failed" | "done";
  drawn?: boolean;
}

export interface CastView extends NodeFlowCast {
  image: ShotMedia | null;
  locked: boolean;
}

export interface ShotView extends NodeFlowShot {
  image: ShotMedia | null;
  video: ShotMedia | null;
  sceneLocked: boolean;
  motionLocked: boolean;
  videoLocked: boolean;
  missing: boolean;
}

export interface ShotTableView {
  table: NodeFlowShotTable;
  cast: CastView[];
  shots: ShotView[];
  missing: number;
  seconds: number;
}

export type ShotPatch = Partial<
  Pick<NodeFlowShot, "scene" | "motion" | "line" | "speaker" | "seconds" | "castIds">
>;
export type ShotFormat = Pick<NodeFlowShotTable, "aspectRatio" | "imageModel" | "videoModel">;

const oneParagraph = (text: string) => text.replace(/\n\s*\n+/g, "\n").trim();
const lead = (text: string) => text.split(BLANK_LINE, 1)[0] ?? "";

function splitLead(draft: NodeFlowNode["draft"]) {
  const [first, ...rest] = draft.promptParts ?? [];
  if (!first) return { text: lead(draft.prompt), locked: false };
  const locked = first.type !== "text" || (rest.length > 0 && !first.text.includes(BLANK_LINE));
  return { text: lead(draft.prompt), locked };
}

function replaceLead(draft: NodeFlowNode["draft"], text: string): NodeFlowNode["draft"] {
  const swap = (value: string) => text + value.slice(lead(value).length);
  const [first, ...rest] = draft.promptParts ?? [];
  if (!first) return { ...draft, prompt: swap(draft.prompt) };
  if (first.type !== "text" || splitLead(draft).locked) return draft;
  return {
    ...draft,
    prompt: swap(draft.prompt),
    promptParts: [{ type: "text", text: swap(first.text) }, ...rest],
  };
}

function tableNode(document: NodeFlowDocument, tableId: string) {
  const node = document.nodes.find((item) => item.id === tableId);
  return node?.type === "text" && node.shots ? { node, table: node.shots } : null;
}

function patchNode(
  document: NodeFlowDocument,
  nodeId: string | undefined,
  patch: (node: NodeFlowNode) => NodeFlowNode,
): NodeFlowDocument {
  if (!nodeId || isNodeFlowNodeLocked(document, nodeId)) return document;
  let changed = false;
  const nodes = document.nodes.map((node) => {
    if (node.id !== nodeId) return node;
    const next = patch(node);
    changed ||= next !== node;
    return next;
  });
  return changed ? { ...document, nodes } : document;
}

function putTable(
  document: NodeFlowDocument,
  tableId: string,
  update: (table: NodeFlowShotTable) => NodeFlowShotTable,
): NodeFlowDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === tableId && node.shots ? fitTable({ ...node, shots: update(node.shots) }) : node,
    ),
  };
}

function fitTable(node: NodeFlowNode): NodeFlowNode {
  if (node.userResized || !node.shots) return node;
  const height = Math.min(720, Math.max(240, 60 + node.shots.shots.length * 78));
  return { ...node, size: { width: TABLE_WIDTH, height } };
}

function readMedia(
  document: NodeFlowDocument,
  nodes: ReadonlyMap<string, NodeFlowNode>,
  nodeId: string | undefined,
  type: "image" | "video",
): { node: NodeFlowNode; media: ShotMedia } | null {
  const node = nodeId ? nodes.get(nodeId) : undefined;
  if (node?.type !== type) return null;
  const run = document.runs.findLast((item) => item.nodeId === node.id);
  let state: ShotMedia["state"] = node.media ? "done" : "empty";
  if (isNodeFlowNodeLocked(document, node.id)) state = "running";
  else if (!node.media && run?.status === "failed") state = "failed";
  const drawn = !!node.origin;
  return {
    node,
    media: { nodeId: node.id, url: node.media?.url ?? null, state, ...(drawn && { drawn }) },
  };
}

export function readShotTable(document: NodeFlowDocument, tableId: string): ShotTableView | null {
  const found = tableNode(document, tableId);
  if (!found) return null;
  const { table } = found;
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const edges = new Set(document.edges.map(({ source, target }) => `${source}>${target}`));
  const film = new Map(document.timeline?.shots.map((shot) => [shot.nodeId, shot]));
  const cast = table.cast.map((member): CastView => {
    const image = readMedia(document, nodes, member.nodeId, "image");
    const prompt = image && lead(image.node.draft.prompt);
    return {
      ...member,
      nodeId: image?.node.id,
      look: prompt || member.look,
      image: image?.media ?? null,
      locked: image?.media.state === "running" || (!!image && splitLead(image.node.draft).locked),
    };
  });
  const shots = table.shots.map((shot): ShotView => {
    const image = readMedia(document, nodes, shot.imageNodeId, "image");
    const video = readMedia(document, nodes, shot.videoNodeId, "video");
    const scene = image && splitLead(image.node.draft);
    const motion = video && splitLead(video.node.draft);
    const placedLine = video && film.get(video.node.id);
    const castIds = cast
      .filter(({ id, nodeId }) =>
        image && nodeId ? edges.has(`${nodeId}>${image.node.id}`) : shot.castIds.includes(id),
      )
      .map(({ id }) => id);
    const waitsForCast = cast.some(({ id, nodeId }) => !nodeId && castIds.includes(id));
    return {
      ...shot,
      imageNodeId: image?.node.id,
      videoNodeId: video?.node.id,
      scene: scene?.text ?? shot.scene,
      motion: motion?.text ?? shot.motion,
      line: placedLine ? (placedLine.narration ?? "") : shot.line,
      seconds: (video && readFlowAgentSettings(video.node, 1)?.duration) || shot.seconds,
      castIds,
      image: image?.media ?? null,
      video: video?.media ?? null,
      sceneLocked: image?.media.state === "running" || !!scene?.locked,
      motionLocked: video?.media.state === "running" || !!motion?.locked,
      videoLocked: video?.media.state === "running",
      missing: !image || !video || waitsForCast,
    };
  });
  return {
    table,
    cast,
    shots,
    missing: shots.filter((shot) => shot.missing).length,
    seconds: shots.reduce((total, shot) => total + shot.seconds, 0),
  };
}

export function createShotTable(
  response: FlowShotsResponse,
  format: ShotFormat,
  createId: CreateId = () => crypto.randomUUID(),
): NodeFlowShotTable {
  const cast = response.cast.map(({ name, look }) => ({ id: createId(), name, look }));
  const ids = new Map(cast.map(({ id, name }) => [name, id]));
  return {
    ...format,
    cast,
    shots: response.shots.map((shot) => ({
      id: createId(),
      scene: oneParagraph(shot.scene),
      motion: oneParagraph(shot.motion),
      line: shot.line,
      ...(shot.speaker && { speaker: shot.speaker }),
      seconds: closestDuration(format.videoModel, shot.seconds),
      castIds: [...new Set(shot.cast.flatMap((name) => ids.get(name) ?? []))],
    })),
  };
}

export function emptyShotTable(
  format: ShotFormat,
  createId: CreateId = () => crypto.randomUUID(),
): NodeFlowShotTable {
  return { ...format, cast: [], shots: [emptyShot(createId)] };
}

function emptyShot(createId: CreateId): NodeFlowShot {
  return {
    id: createId(),
    scene: "",
    motion: "",
    line: "",
    seconds: DEFAULT_SECONDS,
    castIds: [],
  };
}

export function setShotTable(
  document: NodeFlowDocument,
  tableId: string,
  shots: NodeFlowShotTable | undefined,
  script?: string,
): NodeFlowDocument {
  return patchNode(document, tableId, (node) => {
    if (node.type !== "text") return node;
    const { shots: _shots, ...rest } = node;
    const next = { ...rest, ...(script !== undefined && { text: script }) };
    return shots ? fitTable({ ...next, shots }) : next;
  });
}

function castParts(scene: string, cast: readonly CastView[], intro: string): NodeFlowPromptPart[] {
  if (cast.length === 0) return [{ type: "text", text: scene }];
  return cast.flatMap((member, index): NodeFlowPromptPart[] => [
    {
      type: "text",
      text: `${index === 0 ? `${scene}${BLANK_LINE}${intro} ` : ", "}${member.name} `,
    },
    { type: "reference", nodeId: member.nodeId as string },
  ]);
}

function linkCast(
  document: NodeFlowDocument,
  imageNodeId: string,
  cast: readonly CastView[],
  castIds: readonly string[],
  intro: string,
  createId: CreateId,
): NodeFlowDocument {
  if (isNodeFlowNodeLocked(document, imageNodeId)) return document;
  const placed = cast.filter((member) => member.nodeId && member.nodeId !== imageNodeId);
  const wanted = placed.filter((member) => castIds.includes(member.id));
  const castNodes = new Set(placed.map((member) => member.nodeId));
  const wantedNodes = new Set(wanted.map((member) => member.nodeId));
  const kept = document.edges.filter(
    (edge) =>
      edge.target !== imageNodeId || !castNodes.has(edge.source) || wantedNodes.has(edge.source),
  );
  const linked = new Set(
    kept.filter((edge) => edge.target === imageNodeId).map((edge) => edge.source),
  );
  const next = {
    ...document,
    edges: [
      ...kept,
      ...wanted.flatMap(({ nodeId }) =>
        nodeId && !linked.has(nodeId)
          ? [{ id: createId(), source: nodeId, target: imageNodeId }]
          : [],
      ),
    ],
  };
  return patchNode(next, imageNodeId, (node) => {
    const promptParts = castParts(lead(node.draft.prompt), wanted, intro);
    const prompt = serializeNodeFlowPrompt(promptParts, getNodeFlowReferences(next, imageNodeId));
    const { promptParts: _parts, ...draft } = node.draft;
    return { ...node, draft: { ...draft, prompt, ...(wanted.length > 0 && { promptParts }) } };
  });
}

function setDuration(document: NodeFlowDocument, nodeId: string, seconds: number) {
  return patchNode(document, nodeId, (node) => {
    const inputs = countFlowAgentInputs(document.nodes, document.edges, nodeId);
    const result = applyFlowAgentSettings(node, { duration: seconds }, inputs);
    return "error" in result ? node : { ...node, draft: result.draft };
  });
}

function setNarration(document: NodeFlowDocument, nodeId: string, line: string): NodeFlowDocument {
  const { timeline } = document;
  if (!timeline?.shots.some((shot) => shot.nodeId === nodeId)) return document;
  const shots = timeline.shots.map((shot) => {
    if (shot.nodeId !== nodeId) return shot;
    const { narration: _narration, ...rest } = shot;
    return line ? { ...rest, narration: line } : rest;
  });
  return { ...document, timeline: { ...timeline, shots } };
}

const ALWAYS_SOUNDS = new Set(["muse-video-2", "kling-v4.5-preview"]);

function makesSound(node: NodeFlowNode): boolean {
  const settings = readFlowAgentSettings(node, 1);
  if (!settings?.model || settings.audio === false) return false;
  if (ALWAYS_SOUNDS.has(settings.model)) return true;
  return getVideoModelConfig(settings.model)?.supportsAudio === true;
}

function readsAloud(shot: Pick<NodeFlowShot, "line" | "speaker" | "spoken">): boolean {
  return !!shot.line && !!shot.speaker && !!shot.spoken;
}

function swapSpeech(text: string, spoken: string | undefined, next: string | undefined): string {
  const addition = next ? `${BLANK_LINE}${next}` : "";
  const old = spoken && `${BLANK_LINE}${spoken}`;
  return old && text.includes(old) ? text.replace(old, () => addition) : text + addition;
}

function syncSpeech(
  document: NodeFlowDocument,
  tableId: string,
  shotId: string,
  titles: Pick<ShotTitles, "speech" | "silence">,
): NodeFlowDocument {
  const shot = readShotTable(document, tableId)?.shots.find((item) => item.id === shotId);
  const video = document.nodes.find((node) => node.id === shot?.videoNodeId);
  if (!shot || !video || isNodeFlowNodeLocked(document, video.id)) return document;
  let spoken: string | undefined;
  if (makesSound(video))
    spoken = shot.line && shot.speaker ? titles.speech(shot.speaker, shot.line) : titles.silence;
  if (spoken === shot.spoken) return document;
  const next = patchNode(document, video.id, ({ draft, ...node }) => {
    const parts = draft.promptParts;
    const holder = parts?.findLastIndex((part) => part.type === "text") ?? -1;
    return {
      ...node,
      draft: {
        ...draft,
        prompt: swapSpeech(draft.prompt, shot.spoken, spoken),
        ...(parts && {
          promptParts: parts.map((part, index) =>
            index === holder && part.type === "text"
              ? { ...part, text: swapSpeech(part.text, shot.spoken, spoken) }
              : part,
          ),
        }),
      },
    };
  });
  return putTable(next, tableId, (table) => ({
    ...table,
    shots: table.shots.map(({ spoken: _old, ...item }) => {
      if (item.id !== shotId) return _old ? { ...item, spoken: _old } : item;
      return spoken ? { ...item, spoken } : item;
    }),
  }));
}

export function updateShot(
  document: NodeFlowDocument,
  tableId: string,
  shotId: string,
  patch: ShotPatch,
  titles: Pick<ShotTitles, "castReference" | "speech" | "silence">,
  createId: CreateId = () => crypto.randomUUID(),
): NodeFlowDocument {
  const view = readShotTable(document, tableId);
  const shot = view?.shots.find((item) => item.id === shotId);
  if (!view || !shot) return document;
  const { scene, motion, line, seconds, castIds } = patch;
  const clean = {
    ...patch,
    ...(scene !== undefined && { scene: oneParagraph(scene) }),
    ...(motion !== undefined && { motion: oneParagraph(motion) }),
    ...(line !== undefined && { line: line.replace(/\s*\n\s*/g, " ").trim() }),
  };
  let next = putTable(document, tableId, (table) => ({
    ...table,
    shots: table.shots.map((item) => (item.id === shotId ? { ...item, ...clean } : item)),
  }));
  if (clean.scene !== undefined && !shot.sceneLocked)
    next = patchNode(next, shot.imageNodeId, (node) => ({
      ...node,
      draft: replaceLead(node.draft, clean.scene as string),
    }));
  if (shot.videoNodeId) {
    if (clean.motion !== undefined && !shot.motionLocked)
      next = patchNode(next, shot.videoNodeId, (node) => ({
        ...node,
        draft: replaceLead(node.draft, clean.motion as string),
      }));
    if (seconds !== undefined) next = setDuration(next, shot.videoNodeId, seconds);
    if (clean.line !== undefined) next = setNarration(next, shot.videoNodeId, clean.line);
    next = syncSpeech(next, tableId, shotId, titles);
  }
  if (castIds && shot.imageNodeId)
    next = linkCast(next, shot.imageNodeId, view.cast, castIds, titles.castReference, createId);
  return next;
}

export function updateCast(
  document: NodeFlowDocument,
  tableId: string,
  castId: string,
  patch: Partial<Pick<NodeFlowCast, "name" | "look" | "nodeId">>,
  titles: Pick<ShotTitles, "castReference" | "speech" | "silence">,
  createId: CreateId = () => crypto.randomUUID(),
): NodeFlowDocument {
  const view = readShotTable(document, tableId);
  const member = view?.cast.find((item) => item.id === castId);
  if (!view || !member) return document;
  const name = patch.name?.trim();
  const look = patch.look === undefined ? undefined : oneParagraph(patch.look);
  let next = putTable(document, tableId, (table) => ({
    ...table,
    cast: table.cast.map((item) =>
      item.id === castId
        ? {
            ...item,
            ...patch,
            ...(name !== undefined && { name }),
            ...(look !== undefined && { look }),
          }
        : item,
    ),
    shots: table.shots.map((shot) =>
      name && shot.speaker === member.name ? { ...shot, speaker: name } : shot,
    ),
  }));
  if (name) for (const { id } of view.shots) next = syncSpeech(next, tableId, id, titles);
  if (name !== undefined)
    next = patchNode(next, member.nodeId, (node) =>
      node.title === member.name ? { ...node, title: name } : node,
    );
  if (look !== undefined && !member.locked)
    next = patchNode(next, member.nodeId, (node) =>
      node.draft.prompt.trim() ? { ...node, draft: replaceLead(node.draft, look) } : node,
    );
  if (patch.nodeId === undefined && name === undefined) return next;
  const cast = readShotTable(next, tableId)?.cast ?? [];
  for (const shot of view.shots) {
    if (!shot.imageNodeId || !shot.castIds.includes(castId)) continue;
    if (patch.nodeId && member.nodeId && patch.nodeId !== member.nodeId)
      next = {
        ...next,
        edges: next.edges.filter(
          (edge) => edge.source !== member.nodeId || edge.target !== shot.imageNodeId,
        ),
      };
    next = linkCast(next, shot.imageNodeId, cast, shot.castIds, titles.castReference, createId);
  }
  return next;
}

export function addCast(
  document: NodeFlowDocument,
  tableId: string,
  name: string,
  createId: CreateId = () => crypto.randomUUID(),
): NodeFlowDocument {
  const found = tableNode(document, tableId);
  if (!found || found.table.cast.length >= MAX_FLOW_CAST) return document;
  return putTable(document, tableId, (table) => ({
    ...table,
    cast: [...table.cast, { id: createId(), name, look: "" }],
  }));
}

function dropUnused(document: NodeFlowDocument, nodeIds: readonly (string | undefined)[]) {
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const unused = nodeIds.filter((id): id is string => {
    const node = id ? nodes.get(id) : undefined;
    return !!node && !node.media && !isNodeFlowNodeLocked(document, node.id);
  });
  return unused.length ? removeNodeFlowSelectionPruned(document, unused, []) : document;
}

export function removeCast(
  document: NodeFlowDocument,
  tableId: string,
  castId: string,
  titles: Pick<ShotTitles, "castReference" | "speech" | "silence">,
): NodeFlowDocument {
  const view = readShotTable(document, tableId);
  const member = view?.cast.find((item) => item.id === castId);
  if (!view || !member) return document;
  let next = document;
  for (const shot of view.shots)
    if (shot.castIds.includes(castId))
      next = updateShot(
        next,
        tableId,
        shot.id,
        { castIds: shot.castIds.filter((id) => id !== castId) },
        titles,
      );
  next = putTable(next, tableId, (table) => ({
    ...table,
    cast: table.cast.filter((item) => item.id !== castId),
  }));
  return dropUnused(next, [member.nodeId]);
}

function renumber(
  before: ShotTableView,
  document: NodeFlowDocument,
  tableId: string,
  titles: ShotTitles,
): NodeFlowDocument {
  const after = tableNode(document, tableId)?.table.shots ?? [];
  const position = new Map(after.map((shot, index) => [shot.id, index + 1]));
  const names = new Map<string, [string, string]>();
  before.shots.forEach((shot, index) => {
    const number = position.get(shot.id);
    if (!number || number === index + 1) return;
    if (shot.imageNodeId)
      names.set(shot.imageNodeId, [titles.image(index + 1), titles.image(number)]);
    if (shot.videoNodeId)
      names.set(shot.videoNodeId, [titles.video(index + 1), titles.video(number)]);
  });
  if (names.size === 0) return document;
  return {
    ...document,
    nodes: document.nodes.map((node) => {
      const name = names.get(node.id);
      return name && node.title === name[0] ? { ...node, title: name[1] } : node;
    }),
  };
}

function orderFilm(document: NodeFlowDocument, tableId: string): NodeFlowDocument {
  const { timeline } = document;
  const order = readShotTable(document, tableId)?.shots.flatMap((shot) => shot.videoNodeId ?? []);
  if (!timeline || !order) return document;
  const placed = new Map(timeline.shots.map((shot) => [shot.nodeId, shot]));
  const ours = order.flatMap((id) => placed.get(id) ?? []);
  const members = new Set(ours.map((shot) => shot.nodeId));
  const queue = [...ours];
  const shots = timeline.shots.map((shot) =>
    members.has(shot.nodeId) ? (queue.shift() ?? shot) : shot,
  );
  return shots.every((shot, index) => shot === timeline.shots[index])
    ? document
    : { ...document, timeline: { ...timeline, shots } };
}

export function addShot(
  document: NodeFlowDocument,
  tableId: string,
  index: number,
  titles: ShotTitles,
  createId: CreateId = () => crypto.randomUUID(),
): NodeFlowDocument {
  const view = readShotTable(document, tableId);
  if (!view || view.shots.length >= MAX_FLOW_SHOTS) return document;
  const next = putTable(document, tableId, (table) => ({
    ...table,
    shots: table.shots.toSpliced(index, 0, emptyShot(createId)),
  }));
  return renumber(view, next, tableId, titles);
}

export function moveShot(
  document: NodeFlowDocument,
  tableId: string,
  from: number,
  to: number,
  titles: ShotTitles,
): NodeFlowDocument {
  const view = readShotTable(document, tableId);
  if (!view?.shots[from] || !view.shots[to] || from === to) return document;
  const next = putTable(document, tableId, (table) => {
    const shots = [...table.shots];
    const [moved] = shots.splice(from, 1);
    return { ...table, shots: moved ? shots.toSpliced(to, 0, moved) : shots };
  });
  return orderFilm(renumber(view, next, tableId, titles), tableId);
}

export function removeShot(
  document: NodeFlowDocument,
  tableId: string,
  shotId: string,
  titles: ShotTitles,
): NodeFlowDocument {
  const view = readShotTable(document, tableId);
  const shot = view?.shots.find((item) => item.id === shotId);
  if (!view || !shot || view.shots.length < 2) return document;
  let next = putTable(document, tableId, (table) => ({
    ...table,
    shots: table.shots.filter((item) => item.id !== shotId),
  }));
  next = renumber(view, next, tableId, titles);
  if (shot.videoNodeId) next = withoutNodeFlowTimelineShots(next, [shot.videoNodeId]);
  return dropUnused(next, [shot.imageNodeId, shot.videoNodeId]);
}

function closestDuration(modelId: string | undefined, seconds: number): number {
  if (!modelId || !isAvailableVideoModel(modelId)) return seconds;
  const options = getVideoModelConfig(modelId)?.supportedDurations ?? [];
  return options.reduce(
    (best, option) =>
      Math.abs(option - seconds) < Math.abs(best - seconds) ||
      (Math.abs(option - seconds) === Math.abs(best - seconds) && option > best)
        ? option
        : best,
    options[0] ?? seconds,
  );
}

function supportedSettings(
  type: "image" | "video",
  newDraft: NewDraft | undefined,
  wish: FlowAgentNodeSettings,
): FlowAgentNodeSettings {
  const inputs = { images: 0, clips: 0 };
  let node = createNodeFlowNode(type, { x: 0, y: 0 }, newDraft?.(type));
  const kept: FlowAgentNodeSettings = {};
  const attempt = (part: FlowAgentNodeSettings) => {
    const result = applyFlowAgentSettings(node, part, inputs);
    if ("error" in result) return;
    node = { ...node, draft: result.draft };
    Object.assign(kept, part);
  };
  if (wish.model) attempt({ model: wish.model });
  if (wish.count) attempt({ count: wish.count });
  if (wish.aspectRatio) attempt({ aspectRatio: wish.aspectRatio });
  if (wish.duration) {
    const model = readFlowAgentSettings(node, 0)?.model;
    attempt({ duration: closestDuration(model, wish.duration) });
  }
  return kept;
}

export function setShotFormat(
  document: NodeFlowDocument,
  tableId: string,
  format: Partial<ShotFormat>,
  titles: Pick<ShotTitles, "speech" | "silence">,
): NodeFlowDocument {
  const view = readShotTable(document, tableId);
  if (!view) return document;
  let next = putTable(document, tableId, (table) => ({
    ...table,
    ...format,
    shots: table.shots.map((shot) => ({
      ...shot,
      seconds: closestDuration(format.videoModel, shot.seconds),
    })),
  }));
  const change = (nodeId: string | undefined, wish: FlowAgentNodeSettings) => {
    next = patchNode(next, nodeId, (node) => {
      const inputs = countFlowAgentInputs(next.nodes, next.edges, node.id);
      let draft = node.draft;
      for (const part of [
        wish.model && { model: wish.model },
        wish.aspectRatio && { aspectRatio: wish.aspectRatio },
      ]) {
        if (!part) continue;
        const result = applyFlowAgentSettings({ ...node, draft }, part, inputs);
        if (!("error" in result)) draft = result.draft;
      }
      return draft === node.draft ? node : { ...node, draft };
    });
  };
  const { aspectRatio, imageModel, videoModel } = format;
  for (const shot of view.shots) {
    change(shot.imageNodeId, { model: imageModel, aspectRatio });
    change(shot.videoNodeId, { model: videoModel, aspectRatio });
    next = syncSpeech(next, tableId, shot.id, titles);
  }
  for (const member of view.cast)
    if (member.image?.state !== "done") change(member.nodeId, { model: imageModel });
  return next;
}

function joinGroup(
  document: NodeFlowDocument,
  added: readonly string[],
  siblings: readonly string[],
  title: string,
): NodeFlowDocument {
  if (added.length === 0) return document;
  const home = document.groups?.find((group) => group.nodeIds.some((id) => siblings.includes(id)));
  if (home && home.nodeIds.length + added.length <= GROUP_LIMIT)
    return {
      ...document,
      groups: document.groups?.map((group) =>
        group.id === home.id ? { ...group, nodeIds: [...group.nodeIds, ...added] } : group,
      ),
    };
  return createNodeFlowGroup(document, added, { title })?.document ?? document;
}

export interface PlacedShots {
  document: NodeFlowDocument;
  nodeIds: string[];
}

export function placeShotTable(
  document: NodeFlowDocument,
  tableId: string,
  {
    titles,
    newDraft,
    createId = () => crypto.randomUUID(),
  }: { titles: ShotTitles; newDraft?: NewDraft; createId?: CreateId },
): PlacedShots | { error: "full" | "nothing" } {
  const found = tableNode(document, tableId);
  const view = readShotTable(document, tableId);
  if (!found || !view) return { error: "nothing" };
  const { table } = found;
  const usedCast = new Set(view.shots.flatMap((shot) => shot.castIds));
  const newCast = view.cast.filter(({ id, nodeId }) => !nodeId && usedCast.has(id));
  const settings = {
    cast: supportedSettings("image", newDraft, {
      model: table.imageModel,
      count: 1,
      aspectRatio: CAST_RATIO,
    }),
    image: supportedSettings("image", newDraft, {
      model: table.imageModel,
      count: 1,
      aspectRatio: table.aspectRatio,
    }),
  };
  const operations: FlowAgentOperation[] = [];
  for (const [row, member] of newCast.entries())
    operations.push({
      type: "add_node",
      refId: `cast:${member.id}`,
      nodeType: "image",
      title: member.name,
      prompt: `${member.look || member.name}${BLANK_LINE}${titles.castSheet}`,
      settings: settings.cast,
      column: 0,
      row,
    });
  let row = 0;
  for (const [index, shot] of view.shots.entries()) {
    if (shot.image && shot.video) continue;
    if (!shot.image)
      operations.push({
        type: "add_node",
        refId: `image:${shot.id}`,
        nodeType: "image",
        title: titles.image(index + 1),
        prompt: shot.scene,
        settings: settings.image,
        column: 1,
        row,
      });
    if (!shot.video)
      operations.push({
        type: "add_node",
        refId: `video:${shot.id}`,
        nodeType: "video",
        title: titles.video(index + 1),
        prompt: shot.motion || titles.stillMotion,
        settings: supportedSettings("video", newDraft, {
          model: table.videoModel,
          aspectRatio: table.aspectRatio,
          duration: shot.seconds,
        }),
        column: 2,
        row,
      });
    operations.push({
      type: "connect",
      source: shot.imageNodeId ?? `image:${shot.id}`,
      target: shot.videoNodeId ?? `video:${shot.id}`,
    });
    row += 1;
  }
  if (operations.length === 0 && view.missing === 0) return { error: "nothing" };
  const firstImage = view.shots.find((shot) => shot.imageNodeId)?.imageNodeId;
  const anchorNode = document.nodes.find((node) => node.id === firstImage) ?? found.node;
  const origin = firstImage
    ? { ...anchorNode.position }
    : {
        x: found.node.position.x + getNodeFlowNodeSize(found.node).width + NODE_FLOW_GAP.x,
        y: found.node.position.y,
      };
  const base = normalizeNodeFlowTimeline(document);
  const { document: grown, result } = applyFlowAgentOperationsToDocument(base, operations, {
    createId,
    newDraft,
    anchorOrigin: origin,
  });
  const requested = operations.filter((operation) => operation.type === "add_node").length;
  const nodeIds = Object.values(result.idMap);
  if (nodeIds.length !== requested) return { error: "full" };
  const placed = (kind: string, id: string) => result.idMap[`${kind}:${id}`];
  let next = putTable(grown, tableId, (current) => ({
    ...current,
    cast: current.cast.map((member) => {
      const nodeId = placed("cast", member.id);
      return nodeId ? { ...member, nodeId } : member;
    }),
    shots: current.shots.map((shot) => {
      const imageNodeId = placed("image", shot.id) ?? shot.imageNodeId;
      const videoNodeId = placed("video", shot.id) ?? shot.videoNodeId;
      return {
        ...shot,
        ...(imageNodeId && { imageNodeId }),
        ...(videoNodeId && { videoNodeId }),
      };
    }),
  }));
  const cast = readShotTable(next, tableId)?.cast ?? [];
  const links = new Map(
    tableNode(next, tableId)?.table.shots.map((shot) => [shot.id, shot] as const),
  );
  for (const shot of view.shots) {
    const imageNodeId = links.get(shot.id)?.imageNodeId;
    if (imageNodeId && shot.missing && shot.castIds.length > 0)
      next = linkCast(next, imageNodeId, cast, shot.castIds, titles.castReference, createId);
  }
  if (next.edges.length > 400) return { error: "full" };
  const filmed = view.shots.flatMap((shot) => {
    const nodeId = placed("video", shot.id);
    return nodeId ? [{ nodeId, ...(shot.line && { narration: shot.line }) }] : [];
  });
  const { timeline } = next;
  const shots = [...(timeline?.shots ?? []), ...filmed];
  if (shots.length > 0)
    next = { ...next, timeline: { transition: "cut" as const, ...timeline, shots } };
  next = orderFilm(next, tableId);
  for (const shot of view.shots) next = syncSpeech(next, tableId, shot.id, titles);
  const newIds = (kind: string) =>
    operations.flatMap((operation) =>
      operation.type === "add_node" && operation.refId.startsWith(`${kind}:`)
        ? [result.idMap[operation.refId] as string]
        : [],
    );
  const known = (ids: readonly (string | undefined)[]) => ids.filter((id) => id !== undefined);
  next = joinGroup(
    next,
    [...newIds("cast"), ...newIds("image")],
    known([...view.shots.map((shot) => shot.imageNodeId)]),
    titles.imageGroup,
  );
  next = joinGroup(
    next,
    newIds("video"),
    known(view.shots.map((shot) => shot.videoNodeId)),
    titles.videoGroup,
  );
  return { document: next, nodeIds };
}

export type ShotStage = "place" | "image" | "video" | "voice" | "film";

export function nextShotStage(document: NodeFlowDocument, view: ShotTableView): ShotStage {
  if (view.missing > 0) return "place";
  const cast = view.cast.filter(({ id }) => view.shots.some((shot) => shot.castIds.includes(id)));
  const pictures = [...cast.map(({ image }) => image), ...view.shots.map(({ image }) => image)];
  if (pictures.some((media) => media?.state !== "done")) return "image";
  if (view.shots.some(({ video }) => video?.state !== "done")) return "video";
  return unvoicedShots(document, view).length > 0 ? "voice" : "film";
}

export function unvoicedShots(document: NodeFlowDocument, view: ShotTableView) {
  const film = new Map(document.timeline?.shots.map((shot) => [shot.nodeId, shot]));
  return view.shots.flatMap(({ videoNodeId, line, speaker, spoken }) => {
    const shot = videoNodeId ? film.get(videoNodeId) : undefined;
    if (
      !shot ||
      !line ||
      readsAloud({ line, speaker, spoken }) ||
      shot.voiceoverNodeId ||
      shot.voiceoverUrl
    )
      return [];
    return [{ nodeId: shot.nodeId, text: line }];
  });
}

export function shotStageGroup(
  document: NodeFlowDocument,
  view: ShotTableView,
  stage: "image" | "video",
): string | undefined {
  const pending = view.shots
    .map((shot) => shot[stage])
    .concat(stage === "image" ? view.cast.map(({ image }) => image) : [])
    .flatMap((media) => (media && media.state !== "done" ? [media.nodeId] : []));
  return document.groups?.find((group) => group.nodeIds.some((id) => pending.includes(id)))?.id;
}
