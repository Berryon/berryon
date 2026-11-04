import type { NodeFlowReference } from "@/lib/node-flow-references";

export interface ImageSlotParseState {
  epoch: number;
  visible: boolean;
  hasImages: boolean;
  edited: boolean;
}

/** Mirror Jf's fresh parse / first populated list gate without changing the PM document. */
export function advanceImageSlotParse(
  state: ImageSlotParseState,
  next: Pick<ImageSlotParseState, "visible" | "hasImages">,
  externalPromptChanged = false,
): ImageSlotParseState {
  const parse =
    externalPromptChanged ||
    (!state.visible && next.visible) ||
    (!state.hasImages && next.hasImages && !state.edited);
  return {
    ...next,
    epoch: state.epoch + Number(parse),
    edited: parse ? false : state.edited,
  };
}

export interface ImageSlotBinding {
  epoch: number;
  nodeId: string | null;
}

/** A bound chip follows source identity until the next explicit presentation parse. */
export function resolveImageSlotBinding(
  previous: ImageSlotBinding | null,
  epoch: number,
  number: number,
  references: readonly NodeFlowReference[],
): ImageSlotBinding {
  if (previous?.epoch === epoch) return previous;
  const reference = references.find(
    (item) => item.type === "image" && item.number === number && item.media,
  );
  return { epoch, nodeId: reference?.nodeId ?? null };
}
