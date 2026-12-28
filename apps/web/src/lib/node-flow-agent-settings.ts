import {
  type FlowAgentNodeSettings,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
  getVideoModelConfig,
  isAvailableVideoModel,
  type NodeFlowNode,
  nodeFlowImageDraftSchema,
  nodeFlowVideoDraftSchema,
  selectableImageAspectRatios,
} from "@repo/shared";
import { getNodeFlowImageModelDefaults, NODE_FLOW_IMAGE_MODELS } from "./node-flow-image-models";
import {
  getNodeFlowImageDraftSettings,
  resolveNodeFlowImageGeneration,
} from "./node-flow-image-settings";
import {
  getNodeFlowVideoAspectRatios,
  getNodeFlowVideoDraftSettings,
  resolveNodeFlowVideoSettings,
  switchNodeFlowVideoModel,
} from "./node-flow-video-settings";

const IMAGE_COUNTS = [1, 2, 3, 4] as const;

type Draft = NodeFlowNode["draft"];
type Result = { draft: Draft } | { error: string };

const unsupported = (name: string, label: string, value: unknown, options: readonly unknown[]) => ({
  error: `${name} does not support ${label} ${value}. Supported: ${options.join(", ")}.`,
});

function applyImageSettings(node: NodeFlowNode, wish: FlowAgentNodeSettings): Result {
  if (wish.duration !== undefined || wish.audio !== undefined)
    return { error: "Image nodes have no duration or audio setting." };
  let image = getNodeFlowImageDraftSettings(node);
  if (wish.model !== undefined && wish.model !== image.model) {
    const target = NODE_FLOW_IMAGE_MODELS.find((item) => item.id === wish.model);
    const defaults = target && getNodeFlowImageModelDefaults(target.id);
    if (!defaults) return { error: `Unknown image model "${wish.model}". Look it up first.` };
    const keepsRatio = target.supportedAspectRatios.includes(image.aspectRatio);
    image =
      keepsRatio && !target.supportsCustomDimensions
        ? { ...defaults, aspectRatio: image.aspectRatio }
        : defaults;
  }
  const model = getImageModelConfig(image.model);
  if (wish.aspectRatio !== undefined) {
    const ratios = selectableImageAspectRatios(model);
    const ratio = nodeFlowImageDraftSchema.shape.aspectRatio.safeParse(wish.aspectRatio);
    if (!ratio.success || !ratios.includes(ratio.data))
      return unsupported(model.name, "aspect ratio", wish.aspectRatio, ratios);
    const { width: _width, height: _height, ...rest } = image;
    image = {
      ...rest,
      aspectRatio: ratio.data,
      ...(model.supportsCustomDimensions &&
        ratio.data !== "auto" &&
        getDefaultGptImage2Dimensions(ratio.data)),
    };
  }
  if (wish.resolution !== undefined) {
    const size = nodeFlowImageDraftSchema.shape.imageSize.safeParse(wish.resolution);
    if (!size.success || !model.supportedSizes.includes(size.data))
      return unsupported(model.name, "resolution", wish.resolution, model.supportedSizes);
    image = {
      ...image,
      imageSize: size.data,
      ...(image.midjourneyOptions && {
        midjourneyOptions: { ...image.midjourneyOptions, hd: size.data === "2K" },
      }),
    };
  }
  const parsedCount = IMAGE_COUNTS.find((value) => value === (wish.count ?? node.draft.count));
  if (!parsedCount) return { error: "An image node makes 1 to 4 images." };
  const draft = { ...node.draft, image, count: parsedCount };
  try {
    resolveNodeFlowImageGeneration({ draft }, 0);
    return { draft };
  } catch {
    if (wish.count === undefined && parsedCount !== 1)
      return applyImageSettings({ ...node, draft: { ...node.draft, count: 1 } }, wish);
    return { error: `${model.name} does not support this combination of settings.` };
  }
}

function applyVideoSettings(
  node: NodeFlowNode,
  wish: FlowAgentNodeSettings,
  inputs: { images: number; clips: number },
): Result {
  if (wish.count !== undefined && wish.count !== 1)
    return { error: "A video node makes one clip. Add another video node for a variant." };
  let video = getNodeFlowVideoDraftSettings(node, inputs.images);
  if (wish.model !== undefined && wish.model !== video.model) {
    const target = nodeFlowVideoDraftSchema.shape.model.safeParse(wish.model);
    if (!target.success || !isAvailableVideoModel(target.data))
      return { error: `Unknown video model "${wish.model}". Look it up first.` };
    video = switchNodeFlowVideoModel(video, target.data, inputs).settings;
  }
  const model = getVideoModelConfig(video.model);
  if (wish.aspectRatio !== undefined) {
    const ratios = getNodeFlowVideoAspectRatios(video.model, video.mode);
    const ratio = ratios.find((item) => item === wish.aspectRatio);
    if (!ratio) return unsupported(model.name, "aspect ratio", wish.aspectRatio, ratios);
    video = { ...video, aspectRatio: ratio };
  }
  if (wish.resolution !== undefined) {
    const options = model.supportedResolutions ?? [];
    const resolution = options.find((item) => item === wish.resolution);
    if (!resolution) return unsupported(model.name, "resolution", wish.resolution, options);
    video = { ...video, resolution };
  }
  if (wish.duration !== undefined) {
    if (!model.supportedDurations.includes(wish.duration))
      return unsupported(
        model.name,
        "a duration in seconds of",
        wish.duration,
        model.supportedDurations,
      );
    video = { ...video, duration: wish.duration };
  }
  if (wish.audio !== undefined) {
    if (!model.supportsAudio && wish.audio)
      return { error: `${model.name} has no switch for generated sound.` };
    if (model.supportsAudio) video = { ...video, audio: wish.audio };
  }
  const draft = { ...node.draft, video };
  try {
    resolveNodeFlowVideoSettings({ draft }, inputs.images);
    return { draft };
  } catch {
    return { error: `${model.name} does not support this combination of settings.` };
  }
}

export function applyFlowAgentSettings(
  node: NodeFlowNode,
  wish: FlowAgentNodeSettings,
  inputs: { images: number; clips: number },
): Result {
  if (node.type === "image") return applyImageSettings(node, wish);
  if (node.type === "video") return applyVideoSettings(node, wish, inputs);
  return { error: `A ${node.type} node has no generation settings.` };
}

export function readFlowAgentSettings(
  node: NodeFlowNode,
  imageCount: number,
): FlowAgentNodeSettings | undefined {
  if (node.type === "image") {
    const { model, aspectRatio, imageSize } = getNodeFlowImageDraftSettings(node);
    return { model, aspectRatio, resolution: imageSize, count: node.draft.count };
  }
  if (node.type !== "video") return undefined;
  const { model, aspectRatio, resolution, duration, audio } = getNodeFlowVideoDraftSettings(
    node,
    imageCount,
  );
  return {
    model,
    aspectRatio,
    duration,
    ...(resolution && { resolution }),
    ...(audio !== undefined && { audio }),
  };
}
