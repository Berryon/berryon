import {
  type NodeFlowDocument,
  type NodeFlowImageEdit,
  type NodeFlowSubmission,
  nodeFlowImageEditSchema,
} from "@repo/shared";
import {
  assertNodeFlowCapacity,
  beginNodeFlowRun,
  createNodeFlowNode,
  getNodeFlowNodeSize,
  getNodeFlowRun,
  isNodeFlowNodeLocked,
} from "./node-flow";

export type ImageEditIntent =
  | {
      sourceId: string;
      signal?: AbortSignal;
      title: string;
      request: NodeFlowImageEdit;
      onInsert: (before: NodeFlowDocument, after: NodeFlowDocument) => void;
    }
  | { retryId: string };

export function prepareNodeFlowImageEdit(
  document: NodeFlowDocument,
  nodeId: string,
  projectId: string,
  intent: ImageEditIntent,
  id: string = crypto.randomUUID(),
) {
  let graph = document;
  let request: NodeFlowImageEdit;
  let inputs: NodeFlowSubmission["inputs"];
  if ("retryId" in intent) {
    const previous = getNodeFlowRun(document, nodeId);
    if (
      !previous ||
      previous.id !== intent.retryId ||
      previous.request.kind !== "image-edit" ||
      (previous.status !== "failed" &&
        previous.status !== "cancelled" &&
        !(previous.status === "succeeded" && !previous.results.length))
    )
      throw new Error("runBusy");
    request = previous.request;
    inputs = previous.inputs;
    if (!previous.taskId) id = previous.id;
  } else {
    if (intent.signal?.aborted) throw new Error("runFailed");
    request = nodeFlowImageEditSchema.parse(intent.request);
    const source = document.nodes.find((n) => n.id === intent.sourceId);
    if (
      source?.type !== "image" ||
      !source.media ||
      source.media.url !== request.input.imageData ||
      isNodeFlowNodeLocked(document, source.id) ||
      document.nodes.some((n) => n.id === nodeId)
    )
      throw new Error("missingReference");
    const position = {
      x: source.position.x + getNodeFlowNodeSize(source).width + 80,
      y: source.position.y,
    };
    const target = createNodeFlowNode("image", position, {
      id: nodeId,
      title: intent.title,
      count: 1,
    });
    const size = getNodeFlowNodeSize(target);
    for (const node of [...document.nodes].sort((a, b) => a.position.y - b.position.y)) {
      const other = getNodeFlowNodeSize(node);
      if (
        node.position.x < position.x + size.width &&
        position.x < node.position.x + other.width &&
        node.position.y < position.y + size.height &&
        position.y < node.position.y + other.height
      )
        position.y = node.position.y + other.height + 80;
    }
    graph = {
      ...document,
      nodes: [...document.nodes, { ...target, position }],
      edges: [...document.edges, { id: crypto.randomUUID(), source: source.id, target: nodeId }],
    };
    inputs = [{ nodeId: source.id, media: { ...source.media } }];
  }
  if (request.input.projectId !== projectId) throw new Error("missingReference");
  const run: NodeFlowSubmission = {
    id,
    nodeId,
    request,
    inputs,
    taskId: null,
    status: "submitting",
    results: [],
    error: null,
  };
  assertNodeFlowCapacity(beginNodeFlowRun(graph, run));
  return { graph, run };
}
