/**
 * Frozen contract for multi-selection auto layout (matrix OR01/OR02).
 * Positions are absolute canvas coordinates and layout only moves nodes; edges and documents are
 * untouched. The top-left anchor of the current selection is preserved.
 */
export type NodeFlowAutoLayoutMode = "grid" | "row" | "column";

export interface NodeFlowLayoutNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NodeFlowLayoutResult {
  id: string;
  x: number;
  y: number;
}

export const NODE_FLOW_LAYOUT_GAPS = [40, 80, 120] as const;
export const NODE_FLOW_LAYOUT_DEFAULT_GAP = 80;

export type NodeFlowLayoutGap = (typeof NODE_FLOW_LAYOUT_GAPS)[number];
