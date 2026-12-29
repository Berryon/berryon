import {
  canonicalFlowValue,
  type NodeFlowDocument,
  type NodeFlowGroup,
  type NodeFlowNode,
  type NodeFlowStack,
  type NodeFlowTimeline,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { editIdleNodeFlow, isNodeFlowRunActive } from "./node-flow";

type Point = NodeFlowNode["position"];
type Size = NodeFlowNode["size"];
const samePoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
const sameSize = (a: Size, b: Size) => a?.width === b?.width && a?.height === b?.height;

type GraphSnapshot = Pick<NodeFlowDocument, "nodes" | "edges"> & {
  groups?: NodeFlowGroup[];
  stacks?: NodeFlowStack[];
  timeline?: NodeFlowTimeline;
  runIds: ReadonlySet<string>;
  finished: NodeFlowDocument["runs"];
  step?: string;
};

export const FILM_AUDIO_STEP = "film-audio:";

function audioBindings(timeline: NodeFlowTimeline | undefined, id: string) {
  const clips = timeline?.shots.filter((shot) => shot.voiceoverNodeId === id) ?? [];
  return [clips.map(({ nodeId }) => nodeId).sort(), timeline?.audio?.musicNodeId === id];
}

/**
 * Polling updates to runs preserve undo and redo stacks. Restoring an older graph or timeline
 * retains newer generated media and origins, and validates the candidate before moving history.
 */
export function createNodeFlowHistory() {
  const past: GraphSnapshot[] = [];
  const future: GraphSnapshot[] = [];
  let group: string | undefined;
  const pendingAudio = new Set<string>();

  const snapshot = ({
    nodes,
    edges,
    groups,
    stacks,
    timeline,
    runs,
  }: NodeFlowDocument): GraphSnapshot => ({
    nodes,
    edges,
    ...(groups !== undefined ? { groups } : {}),
    ...(stacks !== undefined ? { stacks } : {}),
    ...(timeline !== undefined ? { timeline } : {}),
    finished: runs.filter((run) => !isNodeFlowRunActive(run)),
    runIds: new Set(runs.filter((run) => run.status === "succeeded").map((run) => run.id)),
  });

  const restore = (document: NodeFlowDocument, target: GraphSnapshot): NodeFlowDocument | null => {
    const activeRunByNode = new Set(
      document.runs.filter(isNodeFlowRunActive).map((run) => run.nodeId),
    );
    const liveNodesById = new Map(document.nodes.map((node) => [node.id, node]));
    const targetNodeIds = new Set(target.nodes.map((node) => node.id));
    // Never drop an owner node that currently owns an active run or newer generated media.
    for (const activeId of activeRunByNode) {
      if (!targetNodeIds.has(activeId)) return null;
    }
    for (const id of pendingAudio) {
      const live = liveNodesById.get(id);
      const previous = target.nodes.find((node) => node.id === id);
      if (!live || previous?.type !== "audio" || previous.media?.url !== live.media?.url)
        return null;
      const frozen = (node: NodeFlowNode, timeline: NodeFlowTimeline | undefined) =>
        canonicalFlowValue([node.draft, audioBindings(timeline, id)]);
      if (frozen(previous, target.timeline) !== frozen(live, document.timeline)) return null;
    }
    const mergedNodes = target.nodes.map((node) => {
      const live = liveNodesById.get(node.id);
      if (!live) return node;
      if (activeRunByNode.has(node.id)) return live;
      const newerGeneratedMedia =
        live.resultHistory?.some((batch) => !target.runIds.has(batch.runId)) ||
        (live.origin?.runId && !target.runIds.has(live.origin.runId));
      if (!newerGeneratedMedia) return node;
      const { resultPreview: _preview, ...previous } = node;
      return {
        ...previous,
        media: live.media,
        origin: live.origin,
        ...(live.resultHistory !== undefined ? { resultHistory: live.resultHistory } : {}),
        ...(live.resultPreview !== undefined ? { resultPreview: live.resultPreview } : {}),
      };
    });
    // Keep cards materialized by a task that finished after this snapshot, including
    // tasks already in flight at snapshot time. Do not resurrect user-created copies.
    const owners = new Map(document.runs.map((run) => [run.id, run.nodeId]));
    const extras = document.nodes.filter((node) => {
      if (targetNodeIds.has(node.id) || !node.origin || target.runIds.has(node.origin.runId))
        return false;
      const owner = owners.get(node.origin.runId);
      return (
        owner &&
        targetNodeIds.has(owner) &&
        owner !== node.id &&
        (node.id === `result-${node.origin.mediaId}` ||
          node.id.startsWith(`history-${node.origin.mediaId}`))
      );
    });
    const extraIds = new Set(extras.map((node) => node.id));
    const extraEdges = document.edges.filter(
      (edge) => extraIds.has(edge.target) && targetNodeIds.has(edge.source),
    );
    const occupied = new Set(
      [...(target.groups ?? []), ...(target.stacks ?? [])].flatMap((item) => item.nodeIds),
    );
    const extraStacks =
      document.stacks?.filter(
        (stack) =>
          stack.nodeIds.some((id) => extraIds.has(id)) &&
          stack.nodeIds.every(
            (id) => extraIds.has(id) || (targetNodeIds.has(id) && !occupied.has(id)),
          ),
      ) ?? [];
    const next: NodeFlowDocument = {
      ...document,
      nodes: mergedNodes.concat(extras),
      edges: extraEdges.length ? target.edges.concat(extraEdges) : target.edges,
      ...(target.groups !== undefined ? { groups: target.groups } : {}),
      ...(target.stacks !== undefined ? { stacks: target.stacks } : {}),
      ...(target.timeline !== undefined ? { timeline: target.timeline } : {}),
    };
    if (!("groups" in target)) delete next.groups;
    if (!("stacks" in target)) delete next.stacks;
    if (extraStacks.length) next.stacks = [...(target.stacks ?? []), ...extraStacks];
    if (!("timeline" in target)) delete next.timeline;
    // Deleting an owner prunes its takes from the live document. Undo can restore those
    // immutable results, but must never resurrect a polling job or supersede a newer attempt.
    const liveRuns = new Map(document.runs.map((run) => [run.id, run]));
    const required = new Set(
      next.nodes.flatMap((node) => [
        node.origin?.runId,
        ...(node.resultHistory ?? []).map((batch) => batch.runId),
      ]),
    );
    const restored = target.finished.filter(
      (run) =>
        !liveRuns.has(run.id) &&
        (required.has(run.id) || (!liveNodesById.has(run.nodeId) && targetNodeIds.has(run.nodeId))),
    );
    if (restored.length) {
      const missing = new Set(restored.map((run) => run.id));
      const ordered = target.finished.flatMap((run) => {
        const retained = liveRuns.get(run.id);
        if (retained) {
          liveRuns.delete(run.id);
          return [retained];
        }
        return missing.has(run.id) ? [run] : [];
      });
      next.runs = [...ordered, ...liveRuns.values()];
    }
    const idleValidated = editIdleNodeFlow(document, () => next);
    if (idleValidated === document && JSON.stringify(next) !== JSON.stringify(document))
      return null;
    return nodeFlowDocumentSchema.safeParse(idleValidated).success ? idleValidated : null;
  };

  const absorbAudio = (original: NodeFlowNode, result: NodeFlowNode) => {
    const approved = past.findLastIndex((entry) => entry.step?.startsWith(FILM_AUDIO_STEP));
    for (const entry of [...past.slice(approved + 1), ...future])
      entry.nodes = entry.nodes.map((node) =>
        node.id === result.id && node.type === "audio" && node.media?.url === original.media?.url
          ? {
              ...node,
              media: result.media,
              origin: null,
              title: node.title === original.title ? result.title : node.title,
            }
          : node,
      );
  };

  const absorbLayout = (before: NodeFlowDocument, after: NodeFlowDocument) => {
    if (before.nodes === after.nodes) return;
    const previous = new Map(before.nodes.map((node) => [node.id, node]));
    for (const node of after.nodes) {
      const old = previous.get(node.id);
      if (node.type === "audio" && old && node.media && old.media?.url !== node.media.url)
        absorbAudio(old, node);
    }
    const shifts = new Map(
      after.nodes.flatMap((node) => {
        const old = previous.get(node.id);
        return old && (!samePoint(old.position, node.position) || !sameSize(old.size, node.size))
          ? [[node.id, { old, node }] as const]
          : [];
      }),
    );
    if (!shifts.size) return;
    for (const entry of [...past, ...future])
      entry.nodes = entry.nodes.map((item) => {
        const shift = shifts.get(item.id);
        if (!shift) return item;
        const { size, ...rest } = item;
        const nextSize = sameSize(size, shift.old.size) ? shift.node.size : size;
        return {
          ...rest,
          position: samePoint(item.position, shift.old.position)
            ? shift.node.position
            : item.position,
          ...(nextSize && { size: nextSize }),
        };
      });
  };

  return {
    absorbLayout,
    reset() {
      past.length = 0;
      future.length = 0;
      group = undefined;
    },
    setAudioPending(id: string, active: boolean) {
      if (active) pendingAudio.add(id);
      else pendingAudio.delete(id);
    },
    sync(_document: NodeFlowDocument) {
      // System-owned run polling updates no longer clear unrelated graph undo/redo history.
    },
    record(before: NodeFlowDocument, after: NodeFlowDocument, editGroup?: string) {
      if (
        before.nodes === after.nodes &&
        before.edges === after.edges &&
        before.groups === after.groups &&
        before.stacks === after.stacks &&
        before.timeline === after.timeline
      )
        return;
      // Automatic variant calibration must not add Undo steps or discard pending Redo.
      if (editGroup === "image-load") {
        absorbLayout(before, after);
        return;
      }
      if (editGroup?.startsWith("audio-result:")) {
        const id = editGroup.slice("audio-result:".length);
        const result = after.nodes.find((node) => node.id === id);
        const original = before.nodes.find((node) => node.id === id);
        if (result && original) absorbAudio(original, result);
        return;
      }
      if (!editGroup || editGroup !== group) past.push({ ...snapshot(before), step: editGroup });
      if (past.length > 40) past.shift();
      future.length = 0;
      group = editGroup;
    },
    undo(document: NodeFlowDocument): NodeFlowDocument {
      const previous = past.at(-1);
      if (!previous) return document;
      const restored = restore(document, previous);
      if (!restored) return document;
      past.pop();
      future.push({ ...snapshot(document), step: previous.step });
      group = undefined;
      return restored;
    },
    redo(document: NodeFlowDocument): NodeFlowDocument {
      const next = future.at(-1);
      if (!next) return document;
      const restored = restore(document, next);
      if (!restored) return document;
      future.pop();
      past.push({ ...snapshot(document), step: next.step });
      group = undefined;
      return restored;
    },
    currentGroup: () => past.at(-1)?.step,
    undoSteps: () => past.map((entry) => entry.step).reverse(),
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };
}
