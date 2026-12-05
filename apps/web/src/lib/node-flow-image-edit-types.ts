import type { NormalizedCropRect } from "./image-crop-utils";

/**
 * Frozen contract for local image-derivative editing on /flows nodes.
 * Derivatives are produced in the browser, uploaded as assets, and inserted as new image nodes;
 * the source node is never mutated and no generation task is created.
 */
export interface NodeFlowImageEditSource {
  nodeId: string;
  url: string;
  width: number;
  height: number;
  title: string;
}

export interface NodeFlowImageEditSize {
  width: number;
  height: number;
}

export const NODE_FLOW_IMAGE_EDIT_MIN_SIZE = 16;
export const NODE_FLOW_IMAGE_EDIT_MAX_SIZE = 16384;

export interface NodeFlowImageDerivative {
  blob: Blob;
  width: number;
  height: number;
}

export interface NodeFlowCropDialogProps {
  open: boolean;
  source: NodeFlowImageEditSource | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (rect: NormalizedCropRect) => Promise<void>;
}

export interface NodeFlowResizeDialogProps {
  open: boolean;
  source: NodeFlowImageEditSource | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (size: NodeFlowImageEditSize) => Promise<void>;
}
