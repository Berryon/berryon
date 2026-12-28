import type { NodeFlowNode } from "@repo/shared";

export type NodeFlowSize = { width: number; height: number };

const SHORT_SIDE = 250;
const LONG_SIDE_LIMIT = 1_000;
const TEXT_WIDTH = 330;
const TEXT_HEIGHT = { min: 165, max: 450 };
const RATIO_TOLERANCE = 0.02;

function usable(size: Partial<NodeFlowSize> | null | undefined): size is NodeFlowSize {
  return [size?.width, size?.height].every(
    (value) => typeof value === "number" && Number.isFinite(value) && value > 0,
  );
}

export function getNodeFlowRatioSize(ratio: Partial<NodeFlowSize> | null | undefined) {
  if (!usable(ratio)) return undefined;
  const { width, height } = ratio;
  const scale = Math.min(
    SHORT_SIDE / Math.min(width, height),
    LONG_SIDE_LIMIT / Math.max(width, height),
  );
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function parseNodeFlowRatio(value: string | undefined): NodeFlowSize | undefined {
  const [width, height] = (value ?? "").split(":").map(Number);
  const ratio = { width, height };
  return usable(ratio) ? ratio : undefined;
}

export function getNodeFlowFormatRatio(node: Pick<NodeFlowNode, "type" | "draft">) {
  if (node.type === "image") return parseNodeFlowRatio(node.draft.image?.aspectRatio);
  if (node.type === "video") return parseNodeFlowRatio(node.draft.video?.aspectRatio);
  return undefined;
}

export function getNodeFlowNodeRatio(node: NodeFlowNode): NodeFlowSize | undefined {
  if (node.type !== "image" && node.type !== "video") return undefined;
  if (!node.media) return getNodeFlowFormatRatio(node);
  return usable(node.media) ? { width: node.media.width, height: node.media.height } : undefined;
}

export function matchesNodeFlowRatio(size: NodeFlowSize, ratio: NodeFlowSize) {
  return Math.abs((size.width * ratio.height) / (size.height * ratio.width) - 1) <= RATIO_TOLERANCE;
}

export function getNodeFlowTextSize(text: string | undefined): NodeFlowSize {
  const lines = (text ?? "").split("\n").reduce((total, line) => {
    let units = 0;
    for (const char of line) units += /[\u2e80-\uffef]/.test(char) ? 1 : 0.55;
    return total + Math.max(1, Math.ceil(units / 17));
  }, 0);
  const height = Math.ceil((lines * 26 + 32) / 15) * 15;
  return {
    width: TEXT_WIDTH,
    height: Math.min(TEXT_HEIGHT.max, Math.max(TEXT_HEIGHT.min, height)),
  };
}

export function getNodeFlowNodeSize(node: NodeFlowNode): NodeFlowSize {
  const ratio = getNodeFlowNodeRatio(node);
  if (node.size) {
    if (!ratio || node.resultPreview || matchesNodeFlowRatio(node.size, ratio)) return node.size;
    const scale = Math.min(node.size.width / ratio.width, node.size.height / ratio.height);
    return {
      width: Math.max(1, Math.round(ratio.width * scale)),
      height: Math.max(1, Math.round(ratio.height * scale)),
    };
  }
  if (node.type === "audio") return { width: 375, height: 120 };
  if (node.type === "playlist") return { width: 444, height: 250 };
  return (
    getNodeFlowRatioSize(ratio) ?? {
      width: node.type === "video" ? 444 : SHORT_SIDE,
      height: SHORT_SIDE,
    }
  );
}

export function fitNodeFlowFormat(node: NodeFlowNode): NodeFlowNode {
  if (node.media || node.userResized || (node.type !== "image" && node.type !== "video"))
    return node;
  const { size: _size, ...rest } = node;
  const size =
    node.type === "image" ? getNodeFlowRatioSize(getNodeFlowFormatRatio(node)) : undefined;
  return size ? { ...rest, size } : rest;
}
