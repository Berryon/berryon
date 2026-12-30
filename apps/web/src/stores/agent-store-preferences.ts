import {
  type AIModel,
  getImageModelConfig,
  type ImageModelConfig,
  MAX_AGENT_GENERATION_MODEL_PREFERENCES,
  type VideoModelConfig,
} from "@repo/shared";
import type { StoreApi } from "zustand";
import { clampImageParamsForModel, clampVideoParamsForModel } from "@/lib/generation-params";
import {
  isVideoModelIdAvailable,
  refreshVideoModelConfig,
  resolveVideoModelConfig,
} from "@/lib/video-model-catalog";
import {
  readDirectGenerationPreferences,
  writeDirectGenerationPreferences,
} from "./agent-direct-generation-preferences";
import {
  getDefaultAgentModelPreferences,
  readAgentModelPreferences,
  writeAgentModelPreferences,
} from "./agent-model-preferences";
import type { AgentState } from "./agent-store-types";
import {
  DEFAULT_IMAGE_SIZE,
  DEFAULT_MODEL,
  DEFAULT_VIDEO_DURATION,
  DEFAULT_VIDEO_MODEL,
} from "./ai-store-constants";

const COMPOSER_MODE_STORAGE_KEY = "berryon-chat-composer-mode";

function getAvailableVideoModels(models: readonly VideoModelConfig[]): VideoModelConfig[] {
  return models.filter((model) => isVideoModelIdAvailable(model.id));
}

function persistAgentModelPreferences(projectId: string | null, state: AgentState): void {
  if (!projectId) return;
  writeAgentModelPreferences(projectId, {
    mediaMode: state.chatMediaMode,
    autoModel: state.chatAutoModel,
    imageModelIds: state.chatImageModels.map((model) => model.id),
    videoModelIds: state.chatVideoModels.map((model) => model.id),
  });
}

function persistDirectGenerationPreferences(projectId: string | null, state: AgentState): void {
  if (!projectId) return;
  writeDirectGenerationPreferences(projectId, {
    image: {
      modelId: state.directImageModel.id,
      aspectRatio: state.directImageAspectRatio,
      imageSize: state.directImageSize,
      numberOfImages: state.directImageCount,
      quality: state.directImageQuality,
      background: state.directImageBackground,
      width: state.directImageWidth,
      height: state.directImageHeight,
      midjourneyOptions: state.directMidjourneyOptions,
      longImageSkill: state.directLongImageSkill,
      longImageLength: state.directLongImageLength,
      webpageSingleRole: state.directWebpageRole,
    },
    video: {
      modelId: state.directVideoModel.id,
      videoAspectRatio: state.directVideoAspectRatio,
      videoInputMode: state.directVideoInputMode,
      videoDuration: state.directVideoDuration,
      videoResolution: state.directVideoResolution,
    },
  });
}

function getDefaultDirectGenerationState() {
  const imageDefaults = clampImageParamsForModel(DEFAULT_MODEL, { imageSize: DEFAULT_IMAGE_SIZE });
  const videoDefaults = clampVideoParamsForModel(DEFAULT_VIDEO_MODEL, {
    videoDuration: DEFAULT_VIDEO_DURATION,
  });
  return {
    directImageModel: DEFAULT_MODEL,
    directVideoModel: DEFAULT_VIDEO_MODEL,
    directImageAspectRatio: imageDefaults.aspectRatio,
    directImageSize: imageDefaults.imageSize,
    directImageCount: imageDefaults.numberOfImages,
    directImageQuality: imageDefaults.quality,
    directImageBackground: imageDefaults.background,
    directImageWidth: imageDefaults.width,
    directImageHeight: imageDefaults.height,
    directMidjourneyOptions: imageDefaults.midjourneyOptions,
    directLongImageSkill: imageDefaults.longImageSkill,
    directLongImageLength: imageDefaults.longImageLength,
    directWebpageRole: imageDefaults.webpageSingleRole,
    directVideoAspectRatio: videoDefaults.videoAspectRatio,
    directVideoInputMode: undefined,
    directVideoDuration: videoDefaults.videoDuration,
    directVideoResolution: videoDefaults.videoResolution,
  };
}

export function createAgentPreferenceState(
  set: StoreApi<AgentState>["setState"],
  get: StoreApi<AgentState>["getState"],
) {
  return {
    chatMediaMode: "image" as const,
    chatImageModel: DEFAULT_MODEL,
    chatVideoModel: DEFAULT_VIDEO_MODEL,
    chatImageModels: [DEFAULT_MODEL],
    chatVideoModels: [DEFAULT_VIDEO_MODEL],
    chatAutoModel: true,
    chatComposerMode: "generate-image" as const,
    ...getDefaultDirectGenerationState(),
    setChatMediaMode: (mode: AgentState["chatMediaMode"], projectId: string | null) => {
      set({ chatMediaMode: mode });
      persistAgentModelPreferences(projectId, get());
    },
    setChatImageModel: (model: ImageModelConfig, projectId: string | null) => {
      set({ chatImageModel: model });
      persistAgentModelPreferences(projectId, get());
    },
    setChatVideoModel: (model: VideoModelConfig, projectId: string | null) => {
      set({ chatVideoModel: refreshVideoModelConfig(model) });
      persistAgentModelPreferences(projectId, get());
    },
    setChatImageModelEnabled: (
      model: ImageModelConfig,
      enabled: boolean,
      projectId: string | null,
    ) => {
      set((state) => {
        // Auto means every model is available; individual edits only apply once Auto is off.
        if (state.chatAutoModel) return state;
        const current = state.chatImageModels;
        const alreadySelected = current.some((item) => item.id === model.id);
        if (enabled && !alreadySelected && current.length >= MAX_AGENT_GENERATION_MODEL_PREFERENCES)
          return state;
        const next = enabled
          ? [...current.filter((item) => item.id !== model.id), model]
          : current.filter((item) => item.id !== model.id);
        // Keep at least one model checked; turn Auto back on with the Auto switch.
        if (next.length === 0) return state;
        return {
          chatImageModels: next,
          chatImageModel: next[0] ?? state.chatImageModel,
        };
      });
      persistAgentModelPreferences(projectId, get());
    },
    setChatVideoModelEnabled: (
      model: VideoModelConfig,
      enabled: boolean,
      projectId: string | null,
    ) => {
      set((state) => {
        // Auto means every model is available; individual edits only apply once Auto is off.
        if (state.chatAutoModel) return state;
        const current = state.chatVideoModels;
        const selected = refreshVideoModelConfig(model);
        const alreadySelected = current.some((item) => item.id === selected.id);
        if (
          enabled &&
          !alreadySelected &&
          getAvailableVideoModels(current).length >= MAX_AGENT_GENERATION_MODEL_PREFERENCES
        )
          return state;
        const next = enabled
          ? [...current.filter((item) => item.id !== selected.id), selected]
          : current.filter((item) => item.id !== selected.id);
        // Keep at least one model checked; turn Auto back on with the Auto switch.
        if (next.length === 0) return state;
        return {
          chatVideoModels: next,
          chatVideoModel: next[0] ?? state.chatVideoModel,
        };
      });
      persistAgentModelPreferences(projectId, get());
    },
    setChatAutoModel: (auto: boolean, projectId: string | null) => {
      set((state) => ({
        chatAutoModel: auto,
        chatImageModels:
          !auto && state.chatImageModels.length === 0
            ? [state.chatImageModel]
            : state.chatImageModels,
        chatVideoModels:
          !auto && state.chatVideoModels.length === 0
            ? [state.chatVideoModel]
            : state.chatVideoModels,
      }));
      persistAgentModelPreferences(projectId, get());
    },
    getChatGenerationOverrides: () => {
      const state = get();
      if (state.chatAutoModel) return undefined;
      const imageModels = state.chatImageModels.slice(0, MAX_AGENT_GENERATION_MODEL_PREFERENCES);
      const selectedVideoModels = getAvailableVideoModels(state.chatVideoModels);
      const fallbackVideoModel =
        state.chatVideoModels.length === 0 && isVideoModelIdAvailable(state.chatVideoModel.id)
          ? state.chatVideoModel
          : undefined;
      const videoModels = (
        state.chatVideoModels.length > 0
          ? selectedVideoModels
          : fallbackVideoModel
            ? [fallbackVideoModel]
            : []
      ).slice(0, MAX_AGENT_GENERATION_MODEL_PREFERENCES);
      return {
        imageModelId: imageModels[0]?.id ?? state.chatImageModel.id,
        imageModelIds: imageModels.map((model) => model.id),
        ...(videoModels.length > 0 && {
          videoModelId: videoModels[0]!.id,
          videoModelIds: videoModels.map((model) => model.id),
        }),
      };
    },
    hydrateAgentModelPreferences: (projectId: string | null) => {
      if (!projectId) return;
      const preferences = readAgentModelPreferences().byProject[projectId];
      const resolved = preferences ?? getDefaultAgentModelPreferences();
      let imageModel: ImageModelConfig | undefined;
      let videoModel: VideoModelConfig | undefined;
      try {
        imageModel = resolved.imageModelIds[0]
          ? getImageModelConfig(resolved.imageModelIds[0] as AIModel)
          : undefined;
        videoModel = resolved.videoModelIds[0]
          ? resolveVideoModelConfig(resolved.videoModelIds[0])
          : undefined;
      } catch {
        return;
      }
      const imageModels: ImageModelConfig[] = [];
      for (const id of resolved.imageModelIds.slice(0, MAX_AGENT_GENERATION_MODEL_PREFERENCES)) {
        try {
          imageModels.push(getImageModelConfig(id as AIModel));
        } catch {
          // Skip ids that are no longer registered.
        }
      }
      const videoModels: VideoModelConfig[] = [];
      for (const id of resolved.videoModelIds.slice(0, MAX_AGENT_GENERATION_MODEL_PREFERENCES)) {
        try {
          const config = resolveVideoModelConfig(id);
          if (config) videoModels.push(config);
        } catch {
          // Skip ids that are no longer registered.
        }
      }
      set({
        chatMediaMode: resolved.mediaMode,
        chatAutoModel: resolved.autoModel,
        chatImageModels: imageModels.length > 0 ? imageModels : [imageModel ?? DEFAULT_MODEL],
        chatVideoModels: videoModels.length > 0 ? videoModels : [videoModel ?? DEFAULT_VIDEO_MODEL],
        chatImageModel: imageModel ?? imageModels[0] ?? DEFAULT_MODEL,
        chatVideoModel: videoModel ?? videoModels[0] ?? DEFAULT_VIDEO_MODEL,
      });
    },
    setChatComposerMode: (mode: AgentState["chatComposerMode"], projectId: string | null) => {
      set({ chatComposerMode: mode });
      if (!projectId) return;
      try {
        const saved = JSON.parse(
          window.localStorage.getItem(COMPOSER_MODE_STORAGE_KEY) ?? "{}",
        ) as Record<string, string>;
        saved[projectId] = mode;
        window.localStorage.setItem(COMPOSER_MODE_STORAGE_KEY, JSON.stringify(saved));
      } catch {
        // Storage is best-effort; mode still applies for this session.
      }
    },
    setDirectImageModel: (model: ImageModelConfig, projectId: string | null) => {
      const state = get();
      const clamped = clampImageParamsForModel(model, {
        aspectRatio: state.directImageAspectRatio,
        imageSize: state.directImageSize,
        numberOfImages: state.directImageCount,
        quality: state.directImageQuality,
        background: state.directImageBackground,
        width: state.directImageWidth,
        height: state.directImageHeight,
        midjourneyOptions: state.directMidjourneyOptions,
      });
      set({
        directImageModel: model,
        directImageAspectRatio: clamped.aspectRatio,
        directImageSize: clamped.imageSize,
        directImageCount: clamped.numberOfImages,
        directImageQuality: clamped.quality,
        directImageBackground: clamped.background,
        directImageWidth: clamped.width,
        directImageHeight: clamped.height,
        directMidjourneyOptions: clamped.midjourneyOptions,
      });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectVideoModel: (model: VideoModelConfig, projectId: string | null) => {
      const state = get();
      const freshModel = refreshVideoModelConfig(model);
      if (!isVideoModelIdAvailable(freshModel.id)) {
        set({ directVideoModel: freshModel });
        persistDirectGenerationPreferences(projectId, get());
        return;
      }
      const clamped = clampVideoParamsForModel(freshModel, {
        videoAspectRatio: state.directVideoAspectRatio,
        videoInputMode: state.directVideoInputMode,
        videoDuration: state.directVideoDuration,
        videoResolution: state.directVideoResolution,
      });
      set({
        directVideoModel: freshModel,
        directVideoInputMode: state.directVideoInputMode ? clamped.videoInputMode : undefined,
        directVideoAspectRatio: clamped.videoAspectRatio,
        directVideoDuration: clamped.videoDuration,
        directVideoResolution: clamped.videoResolution,
      });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectImageAspectRatio: (
      ratio: AgentState["directImageAspectRatio"],
      projectId: string | null,
    ) => {
      const state = get();
      const clamped = clampImageParamsForModel(state.directImageModel, {
        aspectRatio: ratio,
        imageSize: state.directImageSize,
        numberOfImages: state.directImageCount,
        quality: state.directImageQuality,
        width: state.directImageWidth,
        height: state.directImageHeight,
        midjourneyOptions: state.directMidjourneyOptions,
      });
      set({
        directImageAspectRatio: clamped.aspectRatio,
        directImageWidth: clamped.width,
        directImageHeight: clamped.height,
      });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectImageSize: (size: AgentState["directImageSize"], projectId: string | null) => {
      const state = get();
      const clamped = clampImageParamsForModel(state.directImageModel, {
        aspectRatio: state.directImageAspectRatio,
        imageSize: size,
        numberOfImages: state.directImageCount,
        quality: state.directImageQuality,
        background: state.directImageBackground,
        width: state.directImageWidth,
        height: state.directImageHeight,
        midjourneyOptions: state.directMidjourneyOptions,
      });
      set({ directImageSize: clamped.imageSize, directImageCount: clamped.numberOfImages });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectImageCount: (count: number, projectId: string | null) => {
      set({ directImageCount: count });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectImageQuality: (
      quality: AgentState["directImageQuality"],
      projectId: string | null,
    ) => {
      set({ directImageQuality: quality });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectImageBackground: (
      background: AgentState["directImageBackground"],
      projectId: string | null,
    ) => {
      set({ directImageBackground: background });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectImageDimensions: (
      width: number | undefined,
      height: number | undefined,
      projectId: string | null,
    ) => {
      set({ directImageWidth: width, directImageHeight: height });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectMidjourneyOptions: (
      options: AgentState["directMidjourneyOptions"],
      projectId: string | null,
    ) => {
      set({ directMidjourneyOptions: options });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectLongImageSkill: (
      skill: AgentState["directLongImageSkill"],
      projectId: string | null,
    ) => {
      set({ directLongImageSkill: skill });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectLongImageLength: (
      length: AgentState["directLongImageLength"],
      projectId: string | null,
    ) => {
      set({ directLongImageLength: length });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectWebpageRole: (role: AgentState["directWebpageRole"], projectId: string | null) => {
      set({ directWebpageRole: role });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectVideoAspectRatio: (
      ratio: AgentState["directVideoAspectRatio"],
      projectId: string | null,
    ) => {
      set({ directVideoAspectRatio: ratio });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectVideoDuration: (duration: number, projectId: string | null) => {
      set({ directVideoDuration: duration });
      persistDirectGenerationPreferences(projectId, get());
    },
    setDirectVideoResolution: (
      resolution: AgentState["directVideoResolution"],
      projectId: string | null,
    ) => {
      if (!resolution) return;
      set({ directVideoResolution: resolution });
      persistDirectGenerationPreferences(projectId, get());
    },
    hydrateDirectGenerationPreferences: (projectId: string | null) => {
      if (!projectId) return;
      const preferences = readDirectGenerationPreferences().byProject[projectId];
      if (!preferences) {
        set(getDefaultDirectGenerationState());
        return;
      }
      let imageModel: ImageModelConfig | undefined;
      let videoModel: VideoModelConfig | undefined;
      try {
        imageModel = getImageModelConfig(preferences.image.modelId as AIModel);
        videoModel = resolveVideoModelConfig(preferences.video.modelId);
      } catch {
        set(getDefaultDirectGenerationState());
        return;
      }
      if (imageModel?.retired) imageModel = DEFAULT_MODEL;
      if (videoModel?.retired) videoModel = DEFAULT_VIDEO_MODEL;
      if (!imageModel || !videoModel) {
        set(getDefaultDirectGenerationState());
        return;
      }
      const imageClamped = clampImageParamsForModel(imageModel, preferences.image);
      const videoAvailable = isVideoModelIdAvailable(videoModel.id);
      const videoClamped = videoAvailable
        ? clampVideoParamsForModel(videoModel, preferences.video)
        : {
            videoAspectRatio: preferences.video.videoAspectRatio,
            videoInputMode: preferences.video.videoInputMode,
            videoDuration: preferences.video.videoDuration,
            videoResolution: preferences.video.videoResolution,
          };
      set({
        directImageModel: imageModel,
        directImageAspectRatio: imageClamped.aspectRatio,
        directImageSize: imageClamped.imageSize,
        directImageCount: imageClamped.numberOfImages,
        directImageQuality: imageClamped.quality,
        directImageBackground: imageClamped.background,
        directImageWidth: imageClamped.width,
        directImageHeight: imageClamped.height,
        directMidjourneyOptions: imageClamped.midjourneyOptions,
        directLongImageSkill: preferences.image.longImageSkill ?? imageClamped.longImageSkill,
        directLongImageLength: preferences.image.longImageLength ?? imageClamped.longImageLength,
        directWebpageRole: preferences.image.webpageSingleRole ?? imageClamped.webpageSingleRole,
        directVideoModel: videoModel,
        directVideoInputMode: preferences.video.videoInputMode,
        directVideoAspectRatio: videoClamped.videoAspectRatio,
        directVideoDuration: videoClamped.videoDuration,
        directVideoResolution: videoClamped.videoResolution,
      });
    },
  };
}
