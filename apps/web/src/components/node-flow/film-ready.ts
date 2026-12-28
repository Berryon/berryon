import type { NodeFlowDocument } from "@repo/shared";

export function hasFinishedNodeFlowVideo(document: NodeFlowDocument) {
  return document.nodes.some((node) => node.type === "video" && !!node.media?.url);
}
