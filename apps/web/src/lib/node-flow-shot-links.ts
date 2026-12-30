import type { NodeFlowNode } from "@repo/shared";

export function relinkShotTable(
  node: NodeFlowNode,
  copies: ReadonlyMap<string, string>,
): NodeFlowNode {
  if (!node.shots) return node;
  const link = (id: string | undefined) => (id ? copies.get(id) : undefined);
  return {
    ...node,
    shots: {
      ...node.shots,
      cast: node.shots.cast.map(({ nodeId, ...member }) => {
        const copy = link(nodeId);
        return copy ? { ...member, nodeId: copy } : member;
      }),
      shots: node.shots.shots.map(({ imageNodeId, videoNodeId, ...shot }) => {
        const image = link(imageNodeId);
        const video = link(videoNodeId);
        return {
          ...shot,
          ...(image && { imageNodeId: image }),
          ...(video && { videoNodeId: video }),
        };
      }),
    },
  };
}
