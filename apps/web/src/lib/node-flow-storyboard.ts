import {
  isNodeFlowSubmission,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
} from "@repo/shared";
import { getNodeFlowReferences, previewNodeFlowPrompt } from "./node-flow-references";
import { getNodeFlowRunLifecycle, type NodeFlowRunLifecycleKind } from "./node-flow-run-lifecycle";

/**
 * B1 structured storyboard: derive a shot list from the existing canvas document.
 *
 * The storyboard is a read-only projection — no schema fields, no document writes. A shot is one
 * video node in canvas reading order; its parameters prefer the latest run's frozen request so a
 * generated shot reports what actually produced it, falling back to the node's draft settings.
 */

export interface NodeFlowStoryboardShot {
  /** 1-based shot number in canvas reading order. */
  index: number;
  nodeId: string;
  title: string;
  status: NodeFlowRunLifecycleKind | "idle";
  prompt: string;
  model: string | null;
  mode: string | null;
  duration: number | null;
  resolution: string | null;
  aspectRatio: string | null;
  audio: boolean | null;
  mediaUrl: string | null;
  mediaType: "image" | "video" | null;
  error: string | null;
}

export interface NodeFlowStoryboard {
  shots: NodeFlowStoryboardShot[];
  totalSeconds: number;
  videoCount: number;
}

/** Canvas reading order: top-to-bottom, then left-to-right, then stable by id. */
function compareReadingOrder(a: NodeFlowNode, b: NodeFlowNode): number {
  if (a.position.y !== b.position.y) return a.position.y - b.position.y;
  if (a.position.x !== b.position.x) return a.position.x - b.position.x;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

/** Input mode of a frozen video request, using the same precedence as the composer presentation. */
function frozenModeFromRun(run: NodeFlowRunRecord | null): string | null {
  if (run?.request.kind !== "video") return null;
  const input = run.request.input;
  if (input.videoInputMode) return input.videoInputMode;
  if (!("prompt" in input)) return "text";
  if (input.endImage) return "start-end";
  if (input.startImage) return "first-frame";
  if (input.referenceImages?.length) return "reference";
  return "text";
}

function latestVideoResultUrl(run: NodeFlowRunRecord | null): string | null {
  if (!run) return null;
  for (let index = run.results.length - 1; index >= 0; index -= 1) {
    const result = run.results[index];
    if (result?.mediaType === "video") return result.url;
  }
  return null;
}

function shotForNode(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  index: number,
): NodeFlowStoryboardShot {
  const lifecycle = getNodeFlowRunLifecycle(document, node.id);
  const run = lifecycle.run;
  const frozen = run?.request.kind === "video" ? run.request.input : null;
  const draft = node.draft.video ?? null;
  // A compact take keeps its local edit, but upstream text now comes from the current graph.
  const prompt =
    run && isNodeFlowSubmission(run) && run.request.kind === "video"
      ? run.request.input.prompt
      : run?.promptParts
        ? previewNodeFlowPrompt(
            { prompt: "", promptParts: run.promptParts },
            getNodeFlowReferences(document, node.id),
          ).prompt
        : null;
  // The panel shows what is currently on the canvas (primary take); the frozen run still wins for
  // parameters above, so a history-take switch is visible without rewriting the shot settings.
  const resultUrl = latestVideoResultUrl(run);
  const mediaUrl = node.media?.url ?? resultUrl ?? null;
  const mediaType: NodeFlowStoryboardShot["mediaType"] = mediaUrl !== null ? "video" : null;
  return {
    index,
    nodeId: node.id,
    title: node.title.trim(),
    status: lifecycle.kind,
    prompt: prompt || node.draft.prompt,
    model: frozen?.model ?? draft?.model ?? null,
    mode: frozenModeFromRun(run) ?? draft?.mode ?? null,
    duration: frozen?.duration ?? draft?.duration ?? null,
    resolution: frozen?.resolution ?? draft?.resolution ?? null,
    aspectRatio: frozen?.aspectRatio ?? draft?.aspectRatio ?? null,
    audio: frozen?.audio ?? draft?.audio ?? null,
    mediaUrl,
    mediaType,
    error: lifecycle.error,
  };
}

/** Build the canvas storyboard (video nodes only, canvas reading order). */
export function buildNodeFlowStoryboard(document: NodeFlowDocument): NodeFlowStoryboard {
  const shots = document.nodes
    .filter((node) => node.type === "video")
    .sort(compareReadingOrder)
    .map((node, index) => shotForNode(document, node, index + 1));
  const totalSeconds = shots.reduce((total, shot) => total + (shot.duration ?? 0), 0);
  return {
    shots,
    totalSeconds,
    videoCount: shots.length,
  };
}
