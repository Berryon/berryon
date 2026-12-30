import {
  FLOW_SHOT_LIMITS,
  type NodeFlowCast,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowShot,
  type NodeFlowShotTable,
} from "@repo/shared";
import { isNodeFlowNodeLocked } from "./node-flow";
import { readFlowAgentSettings } from "./node-flow-agent-settings";

export const BLANK_LINE = "\n\n";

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
  generating: boolean;
}

export const lead = (text: string) => text.split(BLANK_LINE, 1)[0] ?? "";

export function splitLead(draft: NodeFlowNode["draft"]) {
  const [first, ...rest] = draft.promptParts ?? [];
  if (!first) return { text: lead(draft.prompt), locked: false };
  const locked = first.type !== "text" || (rest.length > 0 && !first.text.includes(BLANK_LINE));
  return { text: lead(draft.prompt), locked };
}

export function tableNode(document: NodeFlowDocument, tableId: string) {
  const node = document.nodes.find((item) => item.id === tableId);
  return node?.type === "text" && node.shots ? { node, table: node.shots } : null;
}

function readMedia(
  document: NodeFlowDocument,
  nodes: ReadonlyMap<string, NodeFlowNode>,
  nodeId: string | undefined,
  type: "image" | "video",
  busy?: ReadonlySet<string>,
): { node: NodeFlowNode; media: ShotMedia } | null {
  const node = nodeId ? nodes.get(nodeId) : undefined;
  if (node?.type !== type) return null;
  const run = document.runs.findLast((item) => item.nodeId === node.id);
  let state: ShotMedia["state"] = node.media ? "done" : "empty";
  if (busy?.has(node.id) || isNodeFlowNodeLocked(document, node.id)) state = "running";
  else if (!node.media && run?.status === "failed") state = "failed";
  const drawn = !!node.origin;
  return {
    node,
    media: { nodeId: node.id, url: node.media?.url ?? null, state, ...(drawn && { drawn }) },
  };
}

export function readShotTable(
  document: NodeFlowDocument,
  tableId: string,
  busy?: ReadonlySet<string>,
): ShotTableView | null {
  const found = tableNode(document, tableId);
  if (!found) return null;
  const { table } = found;
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const edges = new Set(document.edges.map(({ source, target }) => `${source}>${target}`));
  const film = new Map(document.timeline?.shots.map((shot) => [shot.nodeId, shot]));
  const cast = table.cast.map((member): CastView => {
    const image = readMedia(document, nodes, member.nodeId, "image", busy);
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
    const image = readMedia(document, nodes, shot.imageNodeId, "image", busy);
    const video = readMedia(document, nodes, shot.videoNodeId, "video", busy);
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
    generating: [...cast, ...shots].some(
      (item) =>
        item.image?.state === "running" || ("video" in item && item.video?.state === "running"),
    ),
  };
}

export function snapshotShotTables(document: NodeFlowDocument): NodeFlowDocument {
  if (!document.nodes.some((node) => node.shots)) return document;
  return {
    ...document,
    nodes: document.nodes.map((node) => {
      const view = node.shots && readShotTable(document, node.id);
      if (!node.shots || !view) return node;
      return {
        ...node,
        shots: {
          ...node.shots,
          cast: node.shots.cast.map((member, index) => ({
            ...member,
            look: (view.cast[index]?.look ?? member.look).slice(0, FLOW_SHOT_LIMITS.look),
          })),
          shots: node.shots.shots.map((shot, index) => {
            const live = view.shots[index];
            if (!live) return shot;
            return {
              ...shot,
              scene: live.scene.slice(0, FLOW_SHOT_LIMITS.scene),
              motion: live.motion.slice(0, FLOW_SHOT_LIMITS.motion),
              line: live.line.slice(0, FLOW_SHOT_LIMITS.line),
              seconds: live.seconds,
              castIds: live.castIds,
            };
          }),
        },
      };
    }),
  };
}
