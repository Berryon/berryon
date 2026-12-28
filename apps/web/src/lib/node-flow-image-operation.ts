import {
  type NodeFlowDocument,
  type NodeFlowImageDraft,
  type NodeFlowImageEdit,
  type NodeFlowNode,
  type NodeFlowSubmission,
  type NodeFlowVideoEdit,
  nodeFlowImageEditSchema,
  nodeFlowVideoEditSchema,
} from "@repo/shared";
import {
  assertNodeFlowCapacity,
  beginNodeFlowRun,
  createNodeFlowNode,
  createNodeFlowRun,
  getNodeFlowNodeSize,
  getNodeFlowRun,
  isNodeFlowNodeLocked,
} from "./node-flow";
import { getNodeFlowNodeRatio, getNodeFlowRatioSize } from "./node-flow-node-size";
import { placeBesideNodeFlowNode } from "./node-flow-placement";

export type FlowImageToolRequest =
  | NodeFlowImageEdit
  | {
      kind: "preset";
      approvedMicroUsd: number;
      input: { projectId: string; imageData: string; image: NodeFlowImageDraft; prompt: string };
    };

export type ImageEditIntent =
  | {
      sourceId: string;
      signal?: AbortSignal;
      title: string;
      request: FlowImageToolRequest | NodeFlowVideoEdit;
      onInsert: (before: NodeFlowDocument, after: NodeFlowDocument) => void;
    }
  | { retryId: string };

function getNodeFlowEditSize(
  request: FlowImageToolRequest | NodeFlowVideoEdit,
  source: NodeFlowNode,
) {
  const expanded =
    request.kind === "image-edit" && request.operation === "expand"
      ? getNodeFlowRatioSize({
          width: request.input.targetWidth,
          height: request.input.targetHeight,
        })
      : undefined;
  return (
    expanded ?? getNodeFlowRatioSize(getNodeFlowNodeRatio(source)) ?? getNodeFlowNodeSize(source)
  );
}

export function prepareNodeFlowImageEdit(
  document: NodeFlowDocument,
  nodeId: string,
  projectId: string,
  intent: ImageEditIntent,
  id: string = crypto.randomUUID(),
) {
  let graph = document;
  let request: NodeFlowImageEdit | NodeFlowVideoEdit;
  let inputs: NodeFlowSubmission["inputs"];
  if ("retryId" in intent) {
    const previous = getNodeFlowRun(document, nodeId);
    if (
      !previous ||
      previous.id !== intent.retryId ||
      (previous.request.kind !== "image-edit" && previous.request.kind !== "video-edit") ||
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
    const type = intent.request.kind === "video-edit" ? "video" : "image";
    const url =
      intent.request.kind === "video-edit"
        ? intent.request.input.videoUrl
        : intent.request.input.imageData;
    const source = document.nodes.find((n) => n.id === intent.sourceId);
    if (
      source?.type !== type ||
      !source.media ||
      source.media.url !== url ||
      intent.request.input.projectId !== projectId ||
      isNodeFlowNodeLocked(document, source.id) ||
      document.nodes.some((n) => n.id === nodeId)
    )
      throw new Error("missingReference");
    const preset = intent.request.kind === "preset" ? intent.request.input : undefined;
    const target = createNodeFlowNode(type, source.position, {
      id: nodeId,
      title: intent.title,
      count: 1,
      ...(preset && { image: preset.image, prompt: preset.prompt.trim() }),
    });
    const size = preset && target.size ? target.size : getNodeFlowEditSize(intent.request, source);
    const position = placeBesideNodeFlowNode(document.nodes, source, size);
    graph = {
      ...document,
      nodes: [...document.nodes, { ...target, size, position }],
      edges: [...document.edges, { id: crypto.randomUUID(), source: source.id, target: nodeId }],
    };
    if (intent.request.kind === "preset") {
      return { graph, run: createNodeFlowRun(graph, nodeId, projectId, id) };
    }
    request =
      intent.request.kind === "video-edit"
        ? nodeFlowVideoEditSchema.parse(intent.request)
        : nodeFlowImageEditSchema.parse(intent.request);
    inputs = [
      {
        nodeId: source.id,
        media: { ...source.media },
        ...(type === "video" && { mediaType: type }),
      },
    ];
    if (request.kind === "video-edit") {
      for (const image of request.input.referenceImages ?? []) {
        const ref = document.nodes.find((n) => n.type === "image" && n.media?.url === image);
        if (!ref?.media) throw new Error("missingReference");
        inputs.push({ nodeId: ref.id, mediaType: "image", media: { ...ref.media } });
        graph.edges.push({ id: crypto.randomUUID(), source: ref.id, target: nodeId });
      }
    }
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
