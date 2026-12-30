import {
  flowNodeToken,
  type NodeFlowNode,
  type ReviewThread,
  replaceFlowNodeTokens,
} from "@repo/shared";

export function flowCommentDraft(
  thread: ReviewThread,
  nodes: readonly Pick<NodeFlowNode, "id" | "title" | "type">[],
  current: string,
  fallbackTitle: (type: NodeFlowNode["type"]) => string,
): string | null {
  const comment = thread.comments.find(({ deleted }) => !deleted);
  if (!comment) return null;
  const body = replaceFlowNodeTokens(comment.body, ({ title }) => title).trim();
  const node = nodes.find(({ id, type }) => id === thread.anchor.shapeId && type !== "playlist");
  const request = node
    ? `${flowNodeToken(node.id, node.title || fallbackTitle(node.type))} ${body}`
    : body;
  if (current.includes(request)) return current;
  return current.trim() ? `${current.trimEnd()}\n${request}` : request;
}
