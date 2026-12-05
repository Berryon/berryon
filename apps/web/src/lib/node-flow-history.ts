import type { NodeFlowDocument, NodeFlowGroup, NodeFlowStack } from "@repo/shared";

type GraphSnapshot = Pick<NodeFlowDocument, "nodes" | "edges"> & {
  groups?: NodeFlowGroup[];
  stacks?: NodeFlowStack[];
};

/** History only edits the graph; a paid run change starts a new undo boundary. */
export function createNodeFlowHistory() {
  const past: GraphSnapshot[] = [];
  const future: GraphSnapshot[] = [];
  let runs: NodeFlowDocument["runs"] | undefined;
  let group: string | undefined;
  const sync = (document: NodeFlowDocument) => {
    if (runs !== document.runs) {
      past.length = 0;
      future.length = 0;
      group = undefined;
      runs = document.runs;
    }
  };
  // Optional graph fields stay absent when the document never had them, so an undo/redo restore
  // does not introduce `groups: undefined` / `stacks: undefined` keys into the document.
  const snapshot = ({ nodes, edges, groups, stacks }: NodeFlowDocument): GraphSnapshot => ({
    nodes,
    edges,
    ...(groups !== undefined ? { groups } : {}),
    ...(stacks !== undefined ? { stacks } : {}),
  });
  // A snapshot that predates groups/stacks must remove them on restore instead of keeping the
  // current document's arrays (and must not leave explicit undefined keys behind).
  const restore = (document: NodeFlowDocument, snapshot: GraphSnapshot): NodeFlowDocument => {
    const next: NodeFlowDocument = { ...document, ...snapshot };
    if (!("groups" in snapshot)) delete next.groups;
    if (!("stacks" in snapshot)) delete next.stacks;
    return next;
  };
  return {
    sync,
    record(before: NodeFlowDocument, after: NodeFlowDocument, editGroup?: string) {
      sync(before);
      if (
        before.nodes === after.nodes &&
        before.edges === after.edges &&
        before.groups === after.groups &&
        before.stacks === after.stacks
      )
        return;
      // Automatic variant calibration must not add Undo steps or discard pending Redo.
      if (editGroup === "image-load") return;
      if (!editGroup || editGroup !== group) past.push(snapshot(before));
      if (past.length > 40) past.shift();
      future.length = 0;
      group = editGroup;
    },
    undo(document: NodeFlowDocument): NodeFlowDocument {
      sync(document);
      const previous = past.pop();
      if (!previous) return document;
      future.push(snapshot(document));
      group = undefined;
      return restore(document, previous);
    },
    redo(document: NodeFlowDocument): NodeFlowDocument {
      sync(document);
      const next = future.pop();
      if (!next) return document;
      past.push(snapshot(document));
      group = undefined;
      return restore(document, next);
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };
}
