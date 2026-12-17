import {
  type AIModel,
  getImageModelConfig,
  getVideoModelConfig,
  type ImageModelConfig,
  type VideoModel,
  type VideoModelConfig,
} from "@repo/shared";
import type { StoreApi } from "zustand";
import { clampImageParamsForModel, clampVideoParamsForModel } from "@/lib/generation-params";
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
      set({ chatVideoModel: model });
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
        const next = enabled
          ? [...current.filter((item) => item.id !== model.id), model]
          : current.filter((item) => item.id !== model.id);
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
      return {
        imageModelId: state.chatImageModels[0]?.id ?? state.chatImageModel.id,
        videoModelId: state.chatVideoModels[0]?.id ?? state.chatVideoModel.id,
        imageModelIds: state.chatImageModels.map((model) => model.id),
        videoModelIds: state.chatVideoModels.map((model) => model.id),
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
          ? getVideoModelConfig(resolved.videoModelIds[0] as VideoModel)
          : undefined;
      } catch {
        return;
      }
      const imageModels: ImageModelConfig[] = [];
      for (const id of resolved.imageModelIds) {
        try {
          imageModels.push(getImageModelConfig(id as AIModel));
        } catch {
          // Skip ids that are no longer registered.
        }
      }
      const videoModels: VideoModelConfig[] = [];
      for (const id of resolved.videoModelIds) {
        try {
          videoModels.push(getVideoModelConfig(id as VideoModel));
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
      const clamped = clampVideoParamsForModel(model, {
        videoAspectRatio: state.directVideoAspectRatio,
        videoInputMode: state.directVideoInputMode,
        videoDuration: state.directVideoDuration,
        videoResolution: state.directVideoResolution,
      });
      set({
        directVideoModel: model,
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
        videoModel = getVideoModelConfig(preferences.video.modelId as VideoModel);
      } catch {
        set(getDefaultDirectGenerationState());
        return;
      }
      if (!imageModel || !videoModel) {
        set(getDefaultDirectGenerationState());
        return;
      }
      const imageClamped = clampImageParamsForModel(imageModel, preferences.image);
      const videoClamped = clampVideoParamsForModel(videoModel, preferences.video);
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
