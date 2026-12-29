import type { NodeFlowImageDraft, NodeFlowNode } from "@repo/shared";
import { fitNodeFlowFormat } from "./node-flow-node-size";

function sameImageDraft(
  left: NodeFlowImageDraft | undefined,
  right: NodeFlowImageDraft | undefined,
) {
  if (left === right) return true;
  if (!left || !right) return false;
  const keys = [
    "model",
    "imageSize",
    "aspectRatio",
    "quality",
    "width",
    "height",
    "negativePrompt",
  ] as const;
  const optionKeys = ["hd", "raw", "referenceStrength"] as const;
  return (
    keys.every((key) => left[key] === right[key]) &&
    Boolean(left.midjourneyOptions) === Boolean(right.midjourneyOptions) &&
    optionKeys.every((key) => left.midjourneyOptions?.[key] === right.midjourneyOptions?.[key])
  );
}

/** Carries the node's negative prompt onto a full settings patch (e.g. model switch). */
export function withNodeFlowImageNegativePrompt<T extends { image?: NodeFlowImageDraft }>(
  patch: T | null,
  negativePrompt: string | undefined,
): T | null {
  if (!patch?.image || !negativePrompt) return patch;
  return { ...patch, image: { ...patch.image, negativePrompt } };
}

/**
 * Merges a partial image patch over the node's stored settings. An own `negativePrompt:
 * undefined` clears the optional field (plain spread would keep/resurrect it), while patches
 * without the key keep the stored negative prompt.
 */
export function mergeNodeFlowImageDraftPatch(
  settings: NodeFlowImageDraft,
  patch: Partial<Omit<NodeFlowImageDraft, "model">>,
): NodeFlowImageDraft {
  const merged = { ...settings, ...patch };
  if (Object.hasOwn(patch, "negativePrompt") && patch.negativePrompt === undefined) {
    delete merged.negativePrompt;
  }
  return merged;
}

export function applyNodeFlowImageDraftEdit(
  node: NodeFlowNode,
  update: { image?: NodeFlowImageDraft; count?: 1 | 2 | 3 | 4 },
): NodeFlowNode {
  if (node.type !== "image") return node;
  const sameImage = update.image === undefined || sameImageDraft(node.draft.image, update.image);
  const count = update.count ?? node.draft.count;
  if (sameImage && count === node.draft.count) return node;
  const next = {
    ...node,
    draft: { ...node.draft, count, ...(!sameImage && { image: update.image }) },
  };
  if (
    node.media ||
    update.image === undefined ||
    update.image.aspectRatio === node.draft.image?.aspectRatio
  )
    return next;
  return fitNodeFlowFormat(next);
}
