import type { NodeFlowNode } from "@repo/shared";
import type { Node } from "@xyflow/react";
import { getNodeFlowNodeSize } from "../../lib/node-flow";

export type EditorNode = Node<
  { displayNode: NodeFlowNode; exiting?: boolean; exitAt?: number },
  NodeFlowNode["type"]
>;
export type CommandEditorNode = Node<Record<string, never>, "command">;
export type DisplayNode = EditorNode | CommandEditorNode;

export function syncNodeFlowNodeDimensions(node: NodeFlowNode, previous?: EditorNode) {
  const size = getNodeFlowNodeSize(node);
  if (previous?.resizing)
    return {
      width: previous.width ?? size.width,
      height: previous.height ?? size.height,
      measured: previous.measured,
    };
  return { ...size, measured: previous?.measured ? size : undefined };
}

export function retainNodeFlowExits(
  previous: DisplayNode[],
  next: EditorNode[],
  now: number,
  reducedMotion: boolean,
) {
  if (reducedMotion) return next;
  const present = new Set(next.map((node) => node.id));
  const canonical = previous.filter((node): node is EditorNode => node.type !== "command");
  const exiting = canonical.flatMap((node): EditorNode[] => {
    if (present.has(node.id)) return [];
    const exitAt = node.data.exitAt ?? now + 230;
    if (exitAt <= now) return [];
    return [
      {
        ...node,
        data: { ...node.data, exiting: true, exitAt },
        className: "nf-node-exiting",
        selected: false,
        selectable: false,
        draggable: false,
        connectable: false,
      },
    ];
  });
  return [...next, ...exiting];
}
