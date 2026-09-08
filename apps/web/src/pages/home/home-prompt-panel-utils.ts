import type { AspectRatio } from "@repo/shared";
import { validateGptImage2Dimensions } from "@repo/shared";

export function isHomePromptDimensionsInvalid(input: {
  supportsCustomDimensions: boolean;
  aspectRatio: AspectRatio;
  width?: number;
  height?: number;
}): boolean {
  if (!input.supportsCustomDimensions) return false;
  if (input.aspectRatio === "auto") return false;
  if (!input.width || !input.height) return true;
  return validateGptImage2Dimensions(input.width, input.height) !== null;
}

export function shouldSubmitHomePrompt(
  event: {
    key: string;
    shiftKey: boolean;
    isComposing: boolean;
    keyCode?: number;
    repeat: boolean;
  },
  canCreate: boolean,
) {
  return (
    canCreate &&
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.isComposing &&
    event.keyCode !== 229 &&
    !event.repeat
  );
}
