import type { NodeFlowMedia, NodeFlowVideoDraft } from "@repo/shared";
import type { NodeFlowReference } from "./node-flow-references";

export type NodeFlowVideoFrameRole = "first" | "end";

export interface NodeFlowVideoFrameSlot {
  role: NodeFlowVideoFrameRole;
  edgeId: string;
  media: NodeFlowMedia | null;
  title: string;
}

export interface NodeFlowVideoFramePlan {
  mode: NodeFlowVideoDraft["mode"];
  slots: NodeFlowVideoFrameSlot[];
  canAddFirst: boolean;
  canAddEnd: boolean;
  canSwap: boolean;
  maxFrames: number;
}

function frameSlot(
  role: NodeFlowVideoFrameRole,
  reference: NodeFlowReference,
): NodeFlowVideoFrameSlot {
  return {
    role,
    edgeId: reference.edgeId,
    media: reference.media,
    title: reference.title,
  };
}

function emptyFramePlan(mode: NodeFlowVideoDraft["mode"]): NodeFlowVideoFramePlan {
  return { mode, slots: [], canAddFirst: false, canAddEnd: false, canSwap: false, maxFrames: 0 };
}

/**
 * Pure description of the composer frame strip.
 *
 * Ordered image references fill the slots; `text` and `reference` modes have no frame strip (the
 * reference mode keeps using the existing reference strip). A `start-end` draft may only be holding
 * its first frame, in which case the end slot is still empty and can be added next.
 */
export function getNodeFlowVideoFramePlan(
  settings: Pick<NodeFlowVideoDraft, "mode">,
  references: readonly NodeFlowReference[],
): NodeFlowVideoFramePlan {
  if (settings.mode !== "first-frame" && settings.mode !== "start-end")
    return emptyFramePlan(settings.mode);
  const images = references.filter((reference) => reference.type === "image");
  const [first, end] = images;
  if (settings.mode === "first-frame")
    return {
      mode: settings.mode,
      slots: first ? [frameSlot("first", first)] : [],
      canAddFirst: !first,
      canAddEnd: false,
      canSwap: false,
      maxFrames: 1,
    };
  return {
    mode: settings.mode,
    slots: [first && frameSlot("first", first), end && frameSlot("end", end)].filter(
      (slot): slot is NodeFlowVideoFrameSlot => slot !== undefined,
    ),
    canAddFirst: !first,
    canAddEnd: Boolean(first) && !end,
    canSwap: Boolean(first) && Boolean(end),
    maxFrames: 2,
  };
}
