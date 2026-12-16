import type { NodeFlowDocument, NodeFlowMedia } from "@repo/shared";
import { createNodeFlowNode } from "@/lib/node-flow";

/** One image node to insert for a batch tool (IM16 grid split and future siblings). */
export interface NodeFlowImageInsertEntry {
  position: { x: number; y: number };
  media: NodeFlowMedia;
  title: string;
}

/**
 * Insert all image tiles in one edit for one undo and save. commit validates and shows errors
 * for busy, conflict and document limits. The factory builds nodes and selects the grid on
 * the next layout pass.
 */
export function createNodeFlowImageNodeInserter(
  commit: (update: (document: NodeFlowDocument) => NodeFlowDocument) => boolean,
  pendingSelection: { current: Set<string> | null },
) {
  return (entries: NodeFlowImageInsertEntry[]): { id: string }[] | null => {
    let ids: string[] = [];
    const accepted = commit((document) => {
      const created = entries.map((entry) =>
        createNodeFlowNode("image", entry.position, { media: entry.media, title: entry.title }),
      );
      ids = created.map((node) => node.id);
      pendingSelection.current = new Set(ids);
      return { ...document, nodes: [...document.nodes, ...created] };
    });
    return accepted ? ids.map((id) => ({ id })) : null;
  };
}
