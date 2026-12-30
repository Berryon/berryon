import { resolveImageOutputCount } from "../config/model-registry";
import { getImageModelConfig } from "../config/models";
import { generateImageSchema, generateVideoSchema } from "../schemas/ai-image";
import {
  MAX_NODE_FLOW_PROMPT_LENGTH,
  type NodeFlowDocument,
  type NodeFlowImageDraft,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  type NodeFlowSubmission,
  nodeFlowImageDraftSchema,
} from "../schemas/node-flow";
import { validateGptImage2Dimensions } from "./gpt-image-2-validation";
import { nanoBanana3RequestIssue } from "./nano-banana-3";
import {
  getNodeFlowAssetReferences,
  getNodeFlowPromptParts,
  getNodeFlowReferences,
  type NodeFlowAssetReference,
  type NodeFlowTextInput,
  projectNodeFlowPrompt,
} from "./node-flow-references";
import {
  effectiveNodeFlowVideoDraft,
  resolveNodeFlowVideoGeneration,
  resolveNodeFlowVideoSettings,
  validateNodeFlowVideoClipDurations,
  validateNodeFlowVideoInputCount,
} from "./node-flow-video-settings";
import { quoteFixedOperationMicroUsd, quoteImageMicroUsd } from "./quote";

const LEGACY_IMAGE_SETTINGS: NodeFlowImageDraft = {
  model: "gpt-image-2.5-flare",
  imageSize: "1K",
  aspectRatio: "16:9",
  quality: "medium",
  width: 1536,
  height: 864,
};

export function getNodeFlowImageDraftSettings(node: Pick<NodeFlowNode, "draft">) {
  return node.draft.image ?? { ...LEGACY_IMAGE_SETTINGS };
}
export function resolveNodeFlowImageGeneration(
  node: Pick<NodeFlowNode, "draft">,
  referenceImageCount: number,
  billingEnabled = true,
) {
  const parsed = nodeFlowImageDraftSchema.safeParse(getNodeFlowImageDraftSettings(node));
  const invalid = () => new Error("invalidImageParameters");
  if (
    !parsed.success ||
    !Number.isInteger(node.draft.count) ||
    node.draft.count < 1 ||
    node.draft.count > 4 ||
    !Number.isInteger(referenceImageCount) ||
    referenceImageCount < 0
  )
    throw invalid();

  const settings = parsed.data;
  const model = getImageModelConfig(settings.model);
  if (model.retired) throw new Error("modelRetired");

  const maxReferenceImages = Math.min(model.maxReferenceImages ?? 14, 14);
  if (referenceImageCount > maxReferenceImages) throw new Error("tooManyInputs");
  const numberOfImages = resolveImageOutputCount(model, node.draft.count);
  if (
    numberOfImages > model.maxImages ||
    (!model.supportsN && !model.fixedOutputCount && numberOfImages !== 1) ||
    !model.supportedSizes.includes(settings.imageSize) ||
    (!model.supportsCustomDimensions &&
      !model.supportedAspectRatios.includes(settings.aspectRatio)) ||
    !!model.supportsQuality !== (settings.quality !== undefined)
  )
    throw invalid();

  const hasDimensions = settings.width !== undefined || settings.height !== undefined;
  if (model.supportsCustomDimensions) {
    if (settings.aspectRatio === "auto") {
      if (hasDimensions) throw invalid();
    } else if (
      settings.width === undefined ||
      settings.height === undefined ||
      validateGptImage2Dimensions(settings.width, settings.height)
    )
      throw invalid();
  } else if (hasDimensions) throw invalid();

  const options = settings.midjourneyOptions;
  const supportsMidjourney =
    model.supportsHd || model.supportsRaw || model.supportsReferenceStrength;
  if (options && !supportsMidjourney) throw invalid();
  if (
    (options?.hd && !model.supportsHd) ||
    (options?.raw && !model.supportsRaw) ||
    (options && !model.supportsReferenceStrength && options.referenceStrength !== 1) ||
    (supportsMidjourney && Boolean(options?.hd) !== (settings.imageSize === "2K"))
  )
    throw invalid();

  const input = { ...settings, numberOfImages };

  if (nanoBanana3RequestIssue(input)) throw invalid();
  const microUsd = !billingEnabled
    ? 0
    : quoteImageMicroUsd({
        modelId: input.model,
        imageSize: input.imageSize,
        numberOfImages: input.numberOfImages,
        quality: input.quality,
        aspectRatio: input.aspectRatio,
        width: input.width,
        height: input.height,
        referenceImageCount,
      }).microUsd;
  return { input, microUsd, maxReferenceImages };
}
export function getNodeFlowRun(document: NodeFlowDocument, nodeId: string) {
  return [...document.runs].reverse().find((run) => run.nodeId === nodeId);
}

export function getNodeFlowInputs(
  document: NodeFlowDocument,
  nodeId: string,
): NodeFlowRunRecord["inputs"] {
  return getNodeFlowReferences(document, nodeId).flatMap((reference) => {
    if (!reference.media) return [];
    if (reference.type === "image") {
      return [{ nodeId: reference.nodeId, media: { ...reference.media } }];
    }
    if (reference.type === "video" || reference.type === "audio") {
      return [
        {
          nodeId: reference.nodeId,
          media: { ...reference.media },
          mediaType: reference.type,
        },
      ];
    }
    return [];
  });
}

export function isNodeFlowRunActive(
  run: NodeFlowRunRecord | null | undefined,
): run is NodeFlowSubmission & { status: "submitting" | "unknown" | "queued" | "running" } {
  return !!run && ["submitting", "unknown", "queued", "running"].includes(run.status);
}
export function isNodeFlowConnectionTypeAllowed(
  sourceType: NodeFlowNode["type"],
  targetType: NodeFlowNode["type"],
): boolean {
  if (sourceType === "playlist") return false;
  switch (targetType) {
    case "playlist":
      return sourceType === "video";
    case "image":
      return sourceType === "text" || sourceType === "image";
    case "video":
      return (
        sourceType === "text" ||
        sourceType === "image" ||
        sourceType === "video" ||
        sourceType === "audio"
      );
    case "text":
      return (
        sourceType === "text" ||
        sourceType === "image" ||
        sourceType === "video" ||
        sourceType === "audio"
      );
    case "audio":
      return sourceType === "text";
  }
}

export interface NodeFlowRunInputOptions {
  pendingMediaSourceIds?: ReadonlySet<string>;
}

export interface NodeFlowRunInput {
  node: NodeFlowNode;
  inputs: NodeFlowRunRecord["inputs"];
  textInputs: NodeFlowTextInput[];
  prompt: string;

  referenceImages: string[];

  assetReferences: NodeFlowAssetReference[];
}

export function nodeFlowAngleRequest(document: NodeFlowDocument, node: NodeFlowNode) {
  if (node.type !== "image" || node.draft.prompt.trim()) return null;
  const previous = getNodeFlowRun(document, node.id);
  const request = previous?.request;
  if (request?.kind !== "image-edit" || request.operation !== "angle") return null;
  const edges = document.edges.filter((edge) => edge.target === node.id);
  if (edges.length !== 1 || edges[0].source !== previous?.inputs[0]?.nodeId)
    throw new Error("missingReference");
  return request;
}

export function resolveNodeFlowRunInput(
  document: NodeFlowDocument,
  nodeId: string,
  options: NodeFlowRunInputOptions = {},
): NodeFlowRunInput {
  const node = document.nodes.find((item) => item.id === nodeId);
  if (!node) throw new Error("runFailed");
  if (node.type !== "image" && node.type !== "video") throw new Error("unsupportedNodeType");
  if (
    node.type === "image" &&
    node.draft.image &&
    getImageModelConfig(node.draft.image.model).retired &&
    !nodeFlowAngleRequest(document, node)
  )
    throw new Error("modelRetired");
  const incoming = document.edges.filter((edge) => edge.target === nodeId);
  const nodesById = new Map(document.nodes.map((item) => [item.id, item]));
  const allowedInput = (sourceType: NodeFlowNode["type"] | undefined) => {
    if (!sourceType) return false;
    return isNodeFlowConnectionTypeAllowed(sourceType, node.type);
  };
  if (incoming.some((edge) => !allowedInput(nodesById.get(edge.source)?.type))) {
    throw new Error("unsupportedInputType");
  }
  const pendingMediaSourceIds = options.pendingMediaSourceIds;
  const unresolved = incoming.some((edge) => {
    const source = nodesById.get(edge.source);
    if (!source) return true;
    if (source.type === "text") return false;
    return !source.media && !pendingMediaSourceIds?.has(edge.source);
  });
  if (unresolved) throw new Error("missingReference");
  const inputs = getNodeFlowInputs(document, nodeId);
  const references = getNodeFlowReferences(document, nodeId);
  const { prompt, referenceImages, textInputs } = projectNodeFlowPrompt(node.draft, references);
  const assetReferences = getNodeFlowAssetReferences(node.draft, references);
  if (!prompt.trim() && !nodeFlowAngleRequest(document, node)) throw new Error("missingPrompt");
  if (prompt.length > MAX_NODE_FLOW_PROMPT_LENGTH) throw new Error("promptTooLong");
  if (node.type === "video") {
    const incomingImages = incoming.filter((edge) => nodesById.get(edge.source)?.type === "image");
    const incomingVideos = incoming.filter((edge) => nodesById.get(edge.source)?.type === "video");
    const incomingAudios = incoming.filter((edge) => nodesById.get(edge.source)?.type === "audio");
    const imageInputsCount = pendingMediaSourceIds
      ? incomingImages.length
      : inputs.filter((input) => !input.mediaType || input.mediaType === "image").length;
    const expectedImageCount = imageInputsCount + assetReferences.length;
    const expectedVideoCount = pendingMediaSourceIds
      ? incomingVideos.length
      : inputs.filter((input) => input.mediaType === "video").length;
    const expectedAudioCount = pendingMediaSourceIds
      ? incomingAudios.length
      : inputs.filter((input) => input.mediaType === "audio").length;
    const video = effectiveNodeFlowVideoDraft(node, expectedImageCount, {
      hasAssets: assetReferences.length > 0,
      hasClips: expectedVideoCount + expectedAudioCount > 0,
    });
    const effectiveSettings = resolveNodeFlowVideoSettings({ draft: { ...node.draft, video } });
    validateNodeFlowVideoInputCount(effectiveSettings, expectedImageCount, {
      videoCount: expectedVideoCount,
      audioCount: expectedAudioCount,
    });
    if (expectedVideoCount + expectedAudioCount > 0) {
      const readyVideoDurations = inputs
        .filter((input) => input.mediaType === "video" && !pendingMediaSourceIds?.has(input.nodeId))
        .map((input) => input.media.duration);
      const pendingVideoDurations: number[] = [];
      for (const edge of incomingVideos) {
        if (!pendingMediaSourceIds?.has(edge.source)) continue;
        const sourceNode = nodesById.get(edge.source);
        if (!sourceNode) continue;
        try {
          pendingVideoDurations.push(resolveNodeFlowVideoSettings(sourceNode).duration);
        } catch {}
      }
      const readyAudioDurations = inputs
        .filter((input) => input.mediaType === "audio" && !pendingMediaSourceIds?.has(input.nodeId))
        .map((input) => input.media.duration);
      validateNodeFlowVideoClipDurations(
        effectiveSettings.model,
        [...readyVideoDurations, ...pendingVideoDurations],
        readyAudioDurations,
      );
    }
  }
  return { node, inputs, textInputs, prompt, referenceImages, assetReferences };
}

export function buildNodeFlowSubmission(
  document: NodeFlowDocument,
  nodeId: string,
  projectId: string,
  id: string,
  billingEnabled = true,
): NodeFlowSubmission {
  const { node, inputs, textInputs, prompt, referenceImages, assetReferences } =
    resolveNodeFlowRunInput(document, nodeId);
  const base = {
    id,
    nodeId,
    promptParts: structuredClone(getNodeFlowPromptParts(node)),
    inputs,
    ...(textInputs.length > 0 && { textInputs }),
    taskId: null,
    status: "submitting" as const,
    results: [],
    error: null,
  };
  let run: NodeFlowSubmission;
  const angle = nodeFlowAngleRequest(document, node);
  if (angle) {
    if (inputs.length !== 1 || (inputs[0].mediaType && inputs[0].mediaType !== "image"))
      throw new Error("missingReference");
    return {
      ...base,
      request: {
        ...angle,
        input: { ...angle.input, projectId, imageData: inputs[0].media.url },
        approvedMicroUsd: billingEnabled ? quoteFixedOperationMicroUsd("image-angle").microUsd : 0,
      },
    };
  }
  if (node.type === "image") {
    const generation = resolveNodeFlowImageGeneration(node, referenceImages.length, billingEnabled);
    run = {
      ...base,
      request: {
        kind: "image",
        input: generateImageSchema.parse({
          projectId,
          ...generation.input,
          prompt: prompt.trim(),
          referenceImages,
        }),
      },
    };
  } else {
    const assetReferenceUrls = assetReferences.map((item) => item.media.url);
    const generation = resolveNodeFlowVideoGeneration(node, inputs, { assetReferenceUrls });
    run = {
      ...base,
      request: {
        kind: "video",
        input: generateVideoSchema.parse({
          projectId,
          ...generation.input,
          prompt: prompt.trim(),
        }),
      },
    };
  }
  return run;
}
