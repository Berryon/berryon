import {
  getVideoModelConfig,
  isNodeFlowSubmission,
  type NodeFlowDocument,
  type NodeFlowMedia,
  type NodeFlowNode,
  type NodeFlowPromptPart,
  type NodeFlowRun,
  type NodeFlowRunRecord,
  type NodeFlowSubmission,
  nodeFlowDocumentSchema,
  nodeFlowNodeSchema,
  nodeFlowRunMediaType,
  videoEditDuration,
} from "@repo/shared";
import { getNodeFlowNodeSize, isNodeFlowNodeLocked } from "./node-flow";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings";
import {
  getNodeFlowReferences,
  type NodeFlowReference,
  projectNodeFlowImagePrompt,
} from "./node-flow-references";
import { getNodeFlowResultGeometry } from "./node-flow-result-preview";

export interface NodeFlowResultBatch {
  runId: string;
  run: NodeFlowRunRecord;
  media: NodeFlowMedia[];
}

export function getNodeFlowResultBatches(
  document: NodeFlowDocument,
  nodeId: string,
): NodeFlowResultBatch[] {
  const node = document.nodes.find((item) => item.id === nodeId);
  if (!node) return [];
  return (node.resultHistory ?? []).flatMap((batch) => {
    const run = document.runs.find((item) => item.id === batch.runId);
    if (!run || nodeFlowRunMediaType(run) !== node.type) return [];
    const media: NodeFlowMedia[] = [];
    for (const id of batch.mediaIds) {
      const result = run.results.find(
        (item) => item.mediaId === id && item.mediaType === node.type,
      );
      if (!result) return [];
      media.push({
        id,
        url: result.url,
        ...(run.request.kind === "video-edit" && {
          duration: videoEditDuration(run.request.input),
        }),
        ...(run.request.kind === "video" && { duration: run.request.input.duration }),
        ...(result.width !== undefined && { width: result.width }),
        ...(result.height !== undefined && { height: result.height }),
      });
    }
    return [{ runId: run.id, run, media }];
  });
}

export function getNodeFlowResultCount(document: NodeFlowDocument, nodeId: string): number {
  const ids = new Set(
    getNodeFlowResultBatches(document, nodeId).flatMap((batch) =>
      batch.media.map((media) => media.id),
    ),
  );
  const current = document.nodes.find((node) => node.id === nodeId)?.media;
  if (current) ids.add(current.id);
  return ids.size;
}

type GenerationSubmission = NodeFlowSubmission & NodeFlowRun;

function isGenerationSubmission(run: NodeFlowRunRecord): run is GenerationSubmission {
  return (
    run.request.kind !== "image-edit" &&
    run.request.kind !== "video-edit" &&
    isNodeFlowSubmission(run)
  );
}

function runReferenceImages(run: GenerationSubmission): string[] {
  if (run.request.kind === "image") return run.request.input.referenceImages ?? [];
  const input = run.request.input;
  return (
    input.referenceImages ??
    [input.startImage, input.endImage].filter((url): url is string => typeof url === "string")
  );
}

function matchesFrozenPrompt(
  draft: Pick<NodeFlowNode["draft"], "prompt" | "promptParts">,
  references: readonly NodeFlowReference[],
  run: GenerationSubmission,
): boolean {
  try {
    const projected = projectNodeFlowImagePrompt(draft, references);
    // Video frames keep their roles even when two nodes point to the same image.
    const referenceImages =
      run.request.kind === "video"
        ? references.flatMap((reference) =>
            reference.type === "image" && reference.media ? [reference.media.url] : [],
          )
        : projected.referenceImages;
    return (
      projected.prompt.trim() === run.request.input.prompt &&
      JSON.stringify(referenceImages) === JSON.stringify(runReferenceImages(run))
    );
  } catch {
    return false;
  }
}

function restoredLegacyPromptParts(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  run: GenerationSubmission,
) {
  const references = getNodeFlowReferences(document, node.id);
  const unavailable = () => {
    throw new Error("resultReferencesUnavailable");
  };
  // Without a rich snapshot, only provably equivalent historical inputs can be restored.
  if (
    references.length !== run.inputs.length ||
    run.inputs.some((input) => {
      const reference = references.find((item) => item.nodeId === input.nodeId);
      return (
        reference?.type !== "image" ||
        reference.media?.id !== input.media.id ||
        reference.media.url !== input.media.url
      );
    })
  )
    return unavailable();
  const expected = runReferenceImages(run);
  const equivalent = (draft: Pick<NodeFlowNode["draft"], "prompt" | "promptParts">) =>
    matchesFrozenPrompt(draft, references, run);
  if (equivalent(node.draft)) return structuredClone(node.draft.promptParts);
  const urls = run.inputs.map((input) => input.media.url);
  const inputUrls = run.request.kind === "video" ? urls : [...new Set(urls)];
  if (
    JSON.stringify(inputUrls) !== JSON.stringify(expected) ||
    !equivalent({ prompt: run.request.input.prompt })
  )
    return unavailable();
  return undefined;
}

function restoreFrozenResultParts(
  run: GenerationSubmission,
  parts: NodeFlowPromptPart[],
): NodeFlowPromptPart[] {
  const references: NodeFlowReference[] = run.inputs.map((input, index) => ({
    edgeId: `frozen-${index}`,
    nodeId: input.nodeId,
    type: "image",
    title: "",
    media: input.media,
    number: index + 1,
  }));
  if (
    new Set(run.inputs.map((input) => input.nodeId)).size !== run.inputs.length ||
    !matchesFrozenPrompt({ prompt: run.request.input.prompt, promptParts: parts }, references, run)
  )
    throw new Error("resultReferencesUnavailable");
  const urls = [...new Set(run.inputs.map((input) => input.media.url))];
  return parts.map((part): NodeFlowPromptPart => {
    if (part.type !== "reference") return structuredClone(part);
    const input = run.inputs.find((input) => input.nodeId === part.nodeId);
    if (!input) throw new Error("resultReferencesUnavailable");
    return { type: "image-slot", number: urls.indexOf(input.media.url) + 1 };
  });
}

function restoreFinishedDraft(
  node: NodeFlowNode,
  run: NodeFlowRunRecord,
  references: NodeFlowReference[],
  detach = false,
) {
  if (!run.promptParts) throw new Error("resultReferencesUnavailable");
  const parts = structuredClone(run.promptParts);
  for (const [index, part] of parts.entries()) {
    if (part.type !== "reference") continue;
    // Image references are already slots. Text mentions still bind to the live graph.
    const source = references.find((item) => item.nodeId === part.nodeId && item.type === "text");
    if (!source) {
      // A deleted script cannot be reconstructed. Keep the user's draft when switching media.
      if (!detach) return node.draft;
      throw new Error("resultReferencesUnavailable");
    }
    if (detach) parts[index] = { type: "text", text: source.text ?? "" };
  }
  const draft = restoreResultSettings(node, run, parts);
  if (!draft) return null;
  return { ...draft, prompt: projectNodeFlowImagePrompt(draft, detach ? [] : references).prompt };
}

export function restoreNodeFlowResultDraft(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  run: NodeFlowRunRecord,
): NodeFlowNode["draft"] | null {
  if (run.request.kind === "image-edit" || run.request.kind === "video-edit") return node.draft;
  if (!isGenerationSubmission(run))
    return restoreFinishedDraft(node, run, getNodeFlowReferences(document, node.id));
  const parts =
    run.promptParts === undefined
      ? restoredLegacyPromptParts(document, node, run)
      : restoreFrozenResultParts(run, run.promptParts);
  const draft = restoreResultSettings(node, run, parts);
  if (!draft) return null;
  return {
    ...draft,
    prompt: projectNodeFlowImagePrompt(draft, getNodeFlowReferences(document, node.id)).prompt,
  };
}

export function restoreNodeFlowAppliedResultDraft(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  run: NodeFlowRunRecord,
): NodeFlowNode["draft"] | null {
  if (run.request.kind === "image-edit" || run.request.kind === "video-edit") return node.draft;
  if (!isGenerationSubmission(run))
    return restoreFinishedDraft(node, run, getNodeFlowReferences(document, node.id), true);
  let parts = run.promptParts;
  if (parts !== undefined) {
    parts = restoreFrozenResultParts(run, parts);
  } else {
    const expected = runReferenceImages(run);
    if (expected.length || run.inputs.length) {
      const urls = run.inputs.map((input) => input.media.url);
      const inputUrls = run.request.kind === "video" ? urls : [...new Set(urls)];
      if (
        node.draft.promptParts?.some((part) => part.type !== "text") ||
        !matchesFrozenPrompt(node.draft, getNodeFlowReferences(document, node.id), run) ||
        JSON.stringify(inputUrls) !== JSON.stringify(expected)
      )
        throw new Error("resultReferencesUnavailable");
      parts = restoredLegacyPromptParts(document, node, run);
    }
    parts ??= [{ type: "text", text: run.request.input.prompt }];
  }
  const appliedParts = structuredClone(parts);
  const draft = restoreResultSettings(node, run, appliedParts);
  if (!draft) return null;
  return {
    ...draft,
    prompt: projectNodeFlowImagePrompt({ prompt: draft.prompt, promptParts: appliedParts }, [])
      .prompt,
  };
}

function restoreResultSettings(
  node: NodeFlowNode,
  run: NodeFlowRunRecord,
  promptParts: NodeFlowPromptPart[] | undefined,
): NodeFlowNode["draft"] | null {
  if (run.request.kind === "image-edit" || run.request.kind === "video-edit") return node.draft;
  const { promptParts: _promptParts, ...previous } = node.draft;
  const draft = { ...previous, ...(promptParts !== undefined && { promptParts }) };
  if (run.request.kind === "video") {
    const input = run.request.input;
    let mode = input.videoInputMode;
    if (!mode && "referenceImages" in input && input.referenceImages?.length) mode = "reference";
    if (!mode && "endImage" in input && input.endImage) mode = "start-end";
    if (!mode && "startImage" in input && input.startImage) mode = "first-frame";
    return {
      ...draft,
      prompt: "prompt" in input ? input.prompt : "",
      video: {
        model: input.model,
        mode: mode ?? "text",
        duration: input.duration,
        aspectRatio: input.aspectRatio,
        ...(input.resolution !== undefined && { resolution: input.resolution }),
        // VI05: the frozen request owns the audio switch for capable models; older snapshots that
        // predate the field restore the provider default (audio on). Non-capable models never get
        // an audio field so the draft cannot carry an unsupported setting.
        ...(getVideoModelConfig(input.model).supportsAudio && { audio: input.audio ?? true }),
      },
    };
  }
  const input = run.request.input;
  const next = {
    ...draft,
    prompt: "prompt" in input ? input.prompt : "",
    image: {
      model: input.model,
      imageSize: input.imageSize,
      aspectRatio: input.aspectRatio,
      ...(input.quality !== undefined && { quality: input.quality }),
      ...(input.negativePrompt !== undefined && { negativePrompt: input.negativePrompt }),
      ...(input.width !== undefined && { width: input.width }),
      ...(input.height !== undefined && { height: input.height }),
      ...(input.midjourneyOptions !== undefined && {
        midjourneyOptions: { ...input.midjourneyOptions },
      }),
    },
  };
  const referenceCount =
    "prompt" in input ? (input.referenceImages?.length ?? 0) : (input.referenceCount ?? 0);
  for (const count of [node.draft.count, input.numberOfImages as NodeFlowNode["draft"]["count"]]) {
    try {
      const generation = resolveNodeFlowImageGeneration(
        { draft: { ...next, count } },
        referenceCount,
      );
      if (generation.input.numberOfImages === count) return { ...next, count };
    } catch {
      // A count from the current model may not be supported by the selected historical model.
    }
  }
  return null;
}

export function selectNodeFlowResult(
  document: NodeFlowDocument,
  nodeId: string,
  runId: string,
  mediaId: string,
): NodeFlowDocument {
  const node = document.nodes.find((item) => item.id === nodeId);
  if (!node || isNodeFlowNodeLocked(document, nodeId)) return document;
  const batch = getNodeFlowResultBatches(document, nodeId).find((item) => item.runId === runId);
  const media = batch?.media.find((item) => item.id === mediaId);
  if (!batch || !media) return document;
  const draft = restoreNodeFlowResultDraft(document, node, batch.run);
  if (!draft) return document;
  const { resultPreview: _preview, ...committed } = node;
  const geometry = getNodeFlowResultGeometry(node, media);
  const selected = {
    ...committed,
    ...geometry,
    media,
    origin: { runId, mediaId },
    draft,
    size: geometry.size ?? getNodeFlowNodeSize(node),
  };
  if (
    JSON.stringify(nodeFlowNodeSchema.parse(selected)) ===
    JSON.stringify(nodeFlowNodeSchema.parse(node))
  )
    return document;
  const next = {
    ...document,
    nodes: document.nodes.map((item) => (item.id === nodeId ? selected : item)),
  };
  return nodeFlowDocumentSchema.safeParse(next).success ? next : document;
}
