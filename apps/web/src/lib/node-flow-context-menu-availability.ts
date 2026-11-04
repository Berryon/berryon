/** Frozen availability matrix for the node-flow context menu rows (ND13 action matrix). */
export type NodeFlowContextMenuRowAction =
  | "copy"
  | "paste"
  | "duplicate"
  | "group"
  | "ungroup"
  | "delete"
  | "save"
  | "copyMedia"
  | "download"
  | "applyHistory"
  | "feedback"
  | "upload"
  | "assets"
  | "add"
  | "tools"
  | "undo"
  | "redo"
  | `pin-${string}`;

export interface NodeFlowContextMenuAvailabilityState {
  nodeId?: string;
  nodeType?: "image" | "video" | "audio" | "text";
  hasMedia?: boolean;
  canSave?: boolean;
  canCopyMedia?: boolean;
  canPaste: boolean;
  canGroup?: boolean;
  groupedNodeId?: string | null;
  canUndo: boolean;
  canRedo: boolean;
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
      case "applyHistory":
        return false;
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
      case "feedback":
        return false;
      default:
        return false;
    }
  }
  switch (action) {
    case "upload":
    case "assets":
    case "add":
      return true;
    case "tools":
      return false;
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
