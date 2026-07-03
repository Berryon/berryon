export const LEGACY_EXPAND_MODEL_ID = "fal-ai/nano-banana-2/edit";
export const DEFAULT_EXPAND_MODEL_ID = "fal-ai/flux-2-pro/outpaint";

export type ExpandModelId = typeof LEGACY_EXPAND_MODEL_ID | typeof DEFAULT_EXPAND_MODEL_ID;

export interface ExpandMargins {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function getDefaultExpandModelId(): ExpandModelId {
  return DEFAULT_EXPAND_MODEL_ID;
}

export function isExpandModelId(value: string): value is ExpandModelId {
  return value === DEFAULT_EXPAND_MODEL_ID || value === LEGACY_EXPAND_MODEL_ID;
}
