import type { NodeFlowDocument } from "@repo/shared";

export function getNodeFlowSaveTargets(document: NodeFlowDocument, nodeIds: readonly string[]) {
  const selected = new Set(nodeIds);
  const seen = new Set<string>();
  return document.nodes.flatMap((node) => {
    if (
      !selected.has(node.id) ||
      !node.media ||
      !node.origin ||
      (node.type !== "image" && node.type !== "video") ||
      seen.has(node.media.id)
    )
      return [];
    const media = node.media;
    const run = document.runs.find((item) => item.id === node.origin?.runId);
    if (
      !run?.results.some(
        (result) =>
          result.mediaId === media.id && result.url === media.url && result.mediaType === node.type,
      )
    )
      return [];
    seen.add(media.id);
    return [{ mediaId: media.id, type: node.type, title: node.title, url: media.url }];
  });
}
