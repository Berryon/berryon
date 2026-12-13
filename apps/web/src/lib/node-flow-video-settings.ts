import {
  type GenerateVideo,
  getVideoModelConfig,
  MAGI_2_MODEL_ID,
  magi2AspectRatios,
  mediaReferenceSchema,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  type NodeFlowVideoDraft,
  nodeFlowVideoDraftSchema,
  resolveVideoDuration,
  type VideoAspectRatio,
  type VideoModel,
} from "@repo/shared";

export const DEFAULT_NODE_FLOW_VIDEO_SETTINGS: NodeFlowVideoDraft = {
  model: "veo-3.1-fast-generate-preview",
  mode: "first-frame",
  duration: 4,
  aspectRatio: "16:9",
};

export function getNodeFlowVideoDraftSettings(node: Pick<NodeFlowNode, "draft">, imageCount = 1) {
  const settings = { ...(node.draft.video ?? DEFAULT_NODE_FLOW_VIDEO_SETTINGS) };
  if (!node.draft.video && imageCount === 0) settings.mode = "text";
  const model = getVideoModelConfig(settings.model);
  const resolutions = model?.supportedResolutions;
  if (settings.resolution === undefined && resolutions?.length)
    settings.resolution = resolutions.includes("720p") ? "720p" : resolutions[0];
  if (settings.audio === undefined && model?.supportsAudio) settings.audio = true;
  return settings;
}

function nodeFlowAspectRatios(
  modelId: VideoModel,
  mode: NodeFlowVideoDraft["mode"],
): readonly VideoAspectRatio[] {
  if (modelId !== MAGI_2_MODEL_ID) return getVideoModelConfig(modelId).supportedAspectRatios;
  if (mode === "reference" || mode === "text") return magi2AspectRatios(mode);
  return magi2AspectRatios("image");
}

function clampNodeFlowAspectRatio(
  modelId: VideoModel,
  mode: NodeFlowVideoDraft["mode"],
  aspectRatio: VideoAspectRatio | undefined,
): VideoAspectRatio {
  const allowed = nodeFlowAspectRatios(modelId, mode);
  if (aspectRatio && allowed.includes(aspectRatio)) return aspectRatio;
  return allowed.includes("16:9") ? "16:9" : allowed[0];
}

export function getNodeFlowVideoAspectRatios(
  modelId: VideoModel,
  mode: NodeFlowVideoDraft["mode"],
): readonly VideoAspectRatio[] {
  return nodeFlowAspectRatios(modelId, mode);
}

export function getNodeFlowVideoModes(modelId: VideoModel): NodeFlowVideoDraft["mode"][] {
  const model = getVideoModelConfig(modelId);
  const modes: NodeFlowVideoDraft["mode"][] = ["text"];
  if (model.maxReferenceImages === 0) return modes;
  modes.push("first-frame");
  if (model.supportsStartEndFrames) modes.push("start-end");
  if ((model.maxReferenceImages ?? 1) > 1) modes.push("reference");
  return modes;
}

export function clampNodeFlowVideoSettings(
  modelId: VideoModel,
  wish: Partial<NodeFlowVideoDraft>,
): NodeFlowVideoDraft {
  const model = getVideoModelConfig(modelId);
  const modes = getNodeFlowVideoModes(modelId);
  const mode =
    wish.mode && modes.includes(wish.mode)
      ? wish.mode
      : (modes.find((item) => item === "first-frame") ?? "text");
  let resolution = model.supportedResolutions?.[0];
  if (model.supportedResolutions?.includes("720p")) resolution = "720p";
  if (wish.resolution && model.supportedResolutions?.includes(wish.resolution))
    resolution = wish.resolution;
  return {
    model: modelId,
    mode,
    duration: resolveVideoDuration(model, wish.duration),
    aspectRatio: clampNodeFlowAspectRatio(modelId, mode, wish.aspectRatio),
    ...(resolution && { resolution }),
    // Audio is a provider capability: only capable models keep the persisted wish (audio on by
    // default), and model switches drop it so the payload never carries an unsupported field.
    ...(model.supportsAudio && { audio: wish.audio ?? true }),
  };
}

/**
 * Validates the persisted video settings against the model registry without looking at inputs, so
 * credit quotes and preflight checks can reach the shared pricing table. Throws the same
 * `invalidVideoParameters` key as the generation resolver.
 */
export function resolveNodeFlowVideoSettings(
  node: Pick<NodeFlowNode, "draft">,
  imageCount?: number,
): NodeFlowVideoDraft {
  const parsed = nodeFlowVideoDraftSchema.safeParse(
    getNodeFlowVideoDraftSettings(node, imageCount),
  );
  if (!parsed.success) throw new Error("invalidVideoParameters");
  const settings = parsed.data;
  const model = getVideoModelConfig(settings.model);
  if (
    !getNodeFlowVideoModes(settings.model).includes(settings.mode) ||
    !model.supportedDurations.includes(settings.duration) ||
    !nodeFlowAspectRatios(settings.model, settings.mode).includes(settings.aspectRatio) ||
    (settings.resolution && !model.supportedResolutions?.includes(settings.resolution))
  )
    throw new Error("invalidVideoParameters");
  const { audio, ...parameters } = settings;
  if (!model.supportsAudio) return parameters;
  return { ...parameters, audio: audio ?? true };
}

/**
 * Enforces the per-mode input count contract using only the mode and the expected input count.
 *
 * `start-end` accepts either a prefilled first frame (compiled to the first-frame provider
 * contract) or the full first + end frame pair. `first-frame` still requires exactly one input.
 */
export function syncNodeFlowVideoDraftForImages(
  node: NodeFlowNode,
  imageCount: number,
): NodeFlowNode {
  if (node.type !== "video") return node;
  const current = getNodeFlowVideoDraftSettings(node, imageCount);
  const modes = getNodeFlowVideoModes(current.model);
  let targetMode = current.mode;
  if (imageCount === 0) {
    targetMode = "text";
  } else if (current.mode === "text") {
    if (imageCount === 1 && modes.includes("first-frame")) targetMode = "first-frame";
    else if (imageCount === 2 && modes.includes("start-end")) targetMode = "start-end";
    else if (modes.includes("reference")) targetMode = "reference";
    else if (modes.includes("first-frame")) targetMode = "first-frame";
  } else if (current.mode === "first-frame" && imageCount === 2 && modes.includes("start-end")) {
    targetMode = "start-end";
  } else if (
    (current.mode === "first-frame" || current.mode === "start-end") &&
    imageCount > 2 &&
    modes.includes("reference")
  ) {
    targetMode = "reference";
  }
  if (targetMode === current.mode) return node;
  const clamped = clampNodeFlowVideoSettings(current.model, { ...current, mode: targetMode });
  return {
    ...node,
    draft: {
      ...node.draft,
      video: clamped,
    },
  };
}

export function validateNodeFlowVideoInputCount(
  settings: NodeFlowVideoDraft,
  inputCount: number,
  options: { videoCount?: number; audioCount?: number } = {},
): void {
  const model = getVideoModelConfig(settings.model);
  if (settings.mode === "text" && inputCount > 0) throw new Error("videoTextHasInputs");
  if (settings.mode === "first-frame" && inputCount !== 1)
    throw new Error(inputCount === 0 ? "missingVideoInput" : "videoTooManyFrames");
  if (settings.mode === "start-end" && (inputCount < 1 || inputCount > 2))
    throw new Error(inputCount < 1 ? "missingVideoInput" : "videoTooManyFrames");
  if (
    settings.mode === "reference" &&
    (inputCount < 1 || inputCount > (model.maxReferenceImages ?? 1))
  )
    throw new Error("videoReferenceLimit");
  const videoCount = options.videoCount ?? 0;
  const audioCount = options.audioCount ?? 0;
  if (videoCount > (model.maxReferenceVideos ?? 0)) throw new Error("videoUnsupportedMediaRef");
  if (audioCount > (model.maxReferenceAudios ?? 0)) throw new Error("videoUnsupportedMediaRef");
}

export function resolveNodeFlowVideoGeneration(
  node: Pick<NodeFlowNode, "draft">,
  orderedInputs: readonly NodeFlowRunRecord["inputs"][number][],
  options: { assetReferenceUrls?: readonly string[] } = {},
): { input: Omit<GenerateVideo, "projectId" | "prompt" | "moodboardId"> } {
  const imageInputs = orderedInputs.filter(
    (input) => !input.mediaType || input.mediaType === "image",
  );
  const videoInputs = orderedInputs.filter((input) => input.mediaType === "video");
  const audioInputs = orderedInputs.filter((input) => input.mediaType === "audio");
  const rawImageUrls = [...imageInputs.map((input) => input.media.url)];
  const seenImages = new Set(rawImageUrls);
  for (const url of options.assetReferenceUrls ?? []) {
    if (!seenImages.has(url)) {
      seenImages.add(url);
      rawImageUrls.push(url);
    }
  }
  const settings = resolveNodeFlowVideoSettings(node, rawImageUrls.length);
  const allMediaUrls = orderedInputs.map((input) => input.media.url);
  if (
    allMediaUrls.some((url) => !mediaReferenceSchema.safeParse(url).success) ||
    rawImageUrls.some((url) => !mediaReferenceSchema.safeParse(url).success)
  ) {
    throw new Error("missingReference");
  }
  validateNodeFlowVideoInputCount(settings, rawImageUrls.length, {
    videoCount: videoInputs.length,
    audioCount: audioInputs.length,
  });
  const model = getVideoModelConfig(settings.model);
  const { mode, audio, ...parameters } = settings;
  const input: Omit<GenerateVideo, "projectId" | "prompt" | "moodboardId"> = {
    ...parameters,
    ...(model.supportsAudio && { audio: audio ?? true }),
  };
  if (mode === "first-frame")
    Object.assign(input, { videoInputMode: mode, startImage: rawImageUrls[0] });
  if (mode === "start-end")
    Object.assign(
      input,
      rawImageUrls.length === 2
        ? { videoInputMode: mode, startImage: rawImageUrls[0], endImage: rawImageUrls[1] }
        : // The API/runtime still requires both frames for start-end. A lone prefilled first
          // frame must therefore compile to the existing first-frame provider contract.
          { videoInputMode: "first-frame" as const, startImage: rawImageUrls[0] },
    );
  if (mode === "reference")
    Object.assign(input, { videoInputMode: mode, referenceImages: rawImageUrls });
  if (videoInputs.length > 0) {
    const referenceVideoSeconds = videoInputs
      .map((item) => item.media.duration)
      .filter((duration): duration is number => typeof duration === "number" && duration > 0);
    Object.assign(input, {
      referenceVideos: videoInputs.map((item) => item.media.url),
      ...(referenceVideoSeconds.length === videoInputs.length && { referenceVideoSeconds }),
    });
  }
  if (audioInputs.length > 0) {
    const referenceAudioSeconds = audioInputs
      .map((item) => item.media.duration)
      .filter((duration): duration is number => typeof duration === "number" && duration > 0);
    Object.assign(input, {
      referenceAudios: audioInputs.map((item) => item.media.url),
      ...(referenceAudioSeconds.length === audioInputs.length && { referenceAudioSeconds }),
    });
  }
  return { input };
}
