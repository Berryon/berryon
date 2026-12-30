/** Frozen availability matrix for the node-flow context menu rows (ND13 action matrix). */
export type NodeFlowContextMenuRowAction =
  | "comment"
  | "copy"
  | "paste"
  | "duplicate"
  | "group"
  | "ungroup"
  | "delete"
  | "save"
  | "copyMedia"
  | "download"
  | "upload"
  | "assets"
  | "add"
  | "tidy"
  | "undo"
  | "redo"
  | `pin-${string}`;

export interface NodeFlowContextMenuAvailabilityState {
  nodeId?: string;
  nodeType?: "image" | "video" | "audio" | "text";
  hasMedia?: boolean;
  canSave?: boolean;
  canComment?: boolean;
  canCopyMedia?: boolean;
  canPaste: boolean;
  canGroup?: boolean;
  groupedNodeId?: string | null;
  canUndo: boolean;
  canRedo: boolean;
  canTidy?: boolean;
}

function isNodeMenu(state: NodeFlowContextMenuAvailabilityState): boolean {
  return Boolean(state.nodeId);
}

/**
 * Whether one rendered menu row is actionable. Node rows depend on the node's media/origin/group
 * state; pane rows only expose clipboard/history availability. Pure so the browser matrix has a
 * stable unit-tested contract.
 */
export function isNodeFlowContextMenuRowAvailable(
  action: NodeFlowContextMenuRowAction,
  state: NodeFlowContextMenuAvailabilityState,
): boolean {
  if (action.startsWith("pin-")) return true;
  if (isNodeMenu(state)) {
    switch (action) {
      case "save":
        return Boolean(state.canSave);
      case "comment":
        return Boolean(state.canComment);
      case "download":
        return Boolean(state.hasMedia);
      case "copy":
      case "duplicate":
      case "delete":
        return true;
      case "paste":
        return state.canPaste;
      case "group":
        return Boolean(state.canGroup);
      case "ungroup":
        return Boolean(state.groupedNodeId);
      case "copyMedia":
        return Boolean(state.canCopyMedia);
      default:
        return false;
    }
  }
  switch (action) {
    case "upload":
    case "assets":
    case "add":
      return true;
    case "tidy":
      return Boolean(state.canTidy);
    case "undo":
      return state.canUndo;
    case "redo":
      return state.canRedo;
    case "paste":
      return state.canPaste;
    default:
      return false;
  }
}
