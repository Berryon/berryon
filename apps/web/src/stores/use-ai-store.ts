import { i18n } from "@/i18n";
import { ApiError, api } from "@/lib/api";
import type { AspectRatio, ImageSize, VideoAspectRatio } from "@repo/shared";
import { create } from "zustand";
import {
  DEFAULT_ASPECT_RATIO,
  DEFAULT_IMAGE_SIZE,
  DEFAULT_MODEL,
  DEFAULT_NUMBER_OF_IMAGES,
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION,
  DEFAULT_VIDEO_MODEL,
  type EditMode,
  type ImageModel,
  type MediaMode,
  type VideoModelOption,
} from "./ai-store-constants";
import { type UploadSlice, type UploadTask, createUploadSlice } from "./upload-slice";

// Re-export upload types and selectors
export {
  ASPECT_RATIOS,
  DEFAULT_ASPECT_RATIO,
  DEFAULT_IMAGE_SIZE,
  DEFAULT_MODEL,
  DEFAULT_NUMBER_OF_IMAGES,
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION,
  DEFAULT_VIDEO_MODEL,
  IMAGE_MODELS,
  IMAGE_SIZES,
  VIDEO_ASPECT_RATIOS,
  VIDEO_MODELS,
  type EditMode,
  type ImageModel,
  type MediaMode,
  type VideoModelOption,
} from "./ai-store-constants";
export type { UploadTask };
export {
  MAX_CONCURRENT_UPLOADS,
  selectCanStartNewUpload,
  selectHasFailedUploads,
  selectUploadingCount,
} from "./upload-slice";

// Inpainting target info
export interface InpaintTarget {
  shapeId: string;
  imageData: string;
}

// Generating task info
export interface GeneratingTask {
  id: string;
  shapeId: string;
  prompt: string;
  modelId: string;
  modelName: string;
  aspectRatio: string;
  imageSize: string;
  startedAt: number;
}

interface AIStoreCore {
  // State
  generatingTasks: Map<string, GeneratingTask>;
  currentPrompt: string;
  currentModel: ImageModel;
  aspectRatio: AspectRatio;
  imageSize: ImageSize;
  numberOfImages: number;
  projectId: string | null;
  editMode: EditMode;
  inpaintTarget: InpaintTarget | null;
  isInpainting: boolean;
  isUpscaling: boolean;
  pickRefImageMode: boolean;
  pickTargetTableId: string | null;
  pickRefImageTarget: "storyboard" | "generation" | null;
  onPickRefForGeneration: ((shapeId: string, src: string) => void) | null;
  assetStyleId: string;
  // Video state
  mediaMode: MediaMode;
  currentVideoModel: VideoModelOption;
  videoAspectRatio: VideoAspectRatio;
  videoDuration: number;

  // Computed
  isGenerating: boolean;
  generatingCount: number;

  // Actions
  setProjectId: (projectId: string) => void;
  setCurrentPrompt: (prompt: string) => void;
  setCurrentModel: (model: ImageModel) => void;
  setAspectRatio: (ratio: AspectRatio) => void;
  setImageSize: (size: ImageSize) => void;
  setNumberOfImages: (num: number) => void;
  setMediaMode: (mode: MediaMode) => void;
  setCurrentVideoModel: (model: VideoModelOption) => void;
  setVideoAspectRatio: (ratio: VideoAspectRatio) => void;
  setVideoDuration: (duration: number) => void;
  setAssetStyleId: (id: string) => void;
  startGenerating: (
    taskId: string,
    shapeId: string,
    prompt: string,
    info: { modelId: string; modelName: string; aspectRatio: string; imageSize: string },
  ) => void;
  completeGenerating: (taskId: string) => void;
  failGenerating: (taskId: string) => void;
  enterPickRefImageMode: (tableId: string) => void;
  enterPickRefImageModeForGeneration: (callback: (shapeId: string, src: string) => void) => void;
  exitPickRefImageMode: () => void;
  enterInpaintMode: (shapeId: string, imageData: string) => void;
  exitInpaintMode: () => void;
  inpaintImage: (
    imageData: string,
    maskData: string,
    prompt: string,
  ) => Promise<{ imageUrl: string; imageId: string }>;
  upscaleImage: (
    imageData: string,
    upscaleFactor?: "x2" | "x4",
  ) => Promise<{ imageUrl: string; imageId: string }>;
}

type AIStore = AIStoreCore & UploadSlice;

export const useAIStore = create<AIStore>()((set, get, store) => ({
  // Core state
  generatingTasks: new Map(),
  currentPrompt: "",
  currentModel: DEFAULT_MODEL,
  aspectRatio: DEFAULT_ASPECT_RATIO,
  imageSize: DEFAULT_IMAGE_SIZE,
  numberOfImages: DEFAULT_NUMBER_OF_IMAGES,
  projectId: null,
  editMode: "normal",
  inpaintTarget: null,
  isInpainting: false,
  isUpscaling: false,
  pickRefImageMode: false,
  pickTargetTableId: null,
  pickRefImageTarget: null,
  onPickRefForGeneration: null,
  assetStyleId: "cinematic",
  // Video state
  mediaMode: "image",
  currentVideoModel: DEFAULT_VIDEO_MODEL,
  videoAspectRatio: DEFAULT_VIDEO_ASPECT_RATIO,
  videoDuration: DEFAULT_VIDEO_DURATION,

  // Computed
  get isGenerating() {
    return get().generatingTasks.size > 0;
  },
  get generatingCount() {
    return get().generatingTasks.size;
  },

  // Actions
  setProjectId: (projectId: string) => set({ projectId }),
  setCurrentPrompt: (prompt: string) => set({ currentPrompt: prompt }),
  setCurrentModel: (model: ImageModel) => {
    const state = get();
    const updates: Partial<typeof state> = { currentModel: model };
    // Reset aspect ratio to the model's first supported option when current isn't supported
    if (!model.supportedAspectRatios.includes(state.aspectRatio)) {
      updates.aspectRatio = model.supportedAspectRatios[0] as AspectRatio;
    }
    // Reset image size to the model's first supported option when current isn't supported
    // (Don't hardcode "1K" — seedream models don't support 1K at all)
    if (!model.supportedSizes.includes(state.imageSize)) {
      updates.imageSize = model.supportedSizes[0] as ImageSize;
    }
    // Reset numberOfImages if model doesn't support batch or current value exceeds limit
    if (!model.supportsN || model.maxImages < state.numberOfImages) {
      updates.numberOfImages = model.supportsN ? model.maxImages : 1;
    }
    set(updates);
  },
  setAspectRatio: (ratio: AspectRatio) => set({ aspectRatio: ratio }),
  setImageSize: (size: ImageSize) => set({ imageSize: size }),
  setNumberOfImages: (num: number) => set({ numberOfImages: num }),
  setMediaMode: (mode: MediaMode) => set({ mediaMode: mode }),
  setCurrentVideoModel: (model: VideoModelOption) => {
    const state = get();
    const updates: Partial<typeof state> = { currentVideoModel: model };
    // Reset aspect ratio if not supported by new model
    if (!model.supportedAspectRatios.includes(state.videoAspectRatio)) {
      updates.videoAspectRatio = model.supportedAspectRatios[0] as VideoAspectRatio;
    }
    // Reset duration if not supported by new model
    if (!model.supportedDurations.includes(state.videoDuration)) {
      updates.videoDuration = model.supportedDurations[0];
    }
    set(updates);
  },
  setVideoAspectRatio: (ratio: VideoAspectRatio) => set({ videoAspectRatio: ratio }),
  setVideoDuration: (duration: number) => set({ videoDuration: duration }),
  setAssetStyleId: (id: string) => set({ assetStyleId: id }),
  startGenerating: (
    taskId: string,
    shapeId: string,
    prompt: string,
    info: { modelId: string; modelName: string; aspectRatio: string; imageSize: string },
  ) => {
    const task: GeneratingTask = {
      id: taskId,
      shapeId,
      prompt,
      modelId: info.modelId,
      modelName: info.modelName,
      aspectRatio: info.aspectRatio,
      imageSize: info.imageSize,
      startedAt: Date.now(),
    };

    set((state) => {
      const newTasks = new Map(state.generatingTasks);
      newTasks.set(taskId, task);
      return { generatingTasks: newTasks };
    });
  },

  completeGenerating: (taskId: string) => {
    set((state) => {
      const newTasks = new Map(state.generatingTasks);
      newTasks.delete(taskId);
      return { generatingTasks: newTasks };
    });
  },

  failGenerating: (taskId: string) => {
    set((state) => {
      const newTasks = new Map(state.generatingTasks);
      newTasks.delete(taskId);
      return { generatingTasks: newTasks };
    });
  },

  enterPickRefImageMode: (tableId: string) => {
    set({
      pickRefImageMode: true,
      pickTargetTableId: tableId,
      pickRefImageTarget: "storyboard",
      onPickRefForGeneration: null,
    });
  },
  enterPickRefImageModeForGeneration: (callback: (shapeId: string, src: string) => void) => {
    set({
      pickRefImageMode: true,
      pickTargetTableId: null,
      pickRefImageTarget: "generation",
      onPickRefForGeneration: callback,
    });
  },
  exitPickRefImageMode: () => {
    set({
      pickRefImageMode: false,
      pickTargetTableId: null,
      pickRefImageTarget: null,
      onPickRefForGeneration: null,
    });
  },

  enterInpaintMode: (shapeId: string, imageData: string) => {
    set({ editMode: "inpaint", inpaintTarget: { shapeId, imageData } });
  },

  exitInpaintMode: () => {
    set({ editMode: "normal", inpaintTarget: null });
  },

  inpaintImage: async (imageData: string, maskData: string, prompt: string) => {
    const { projectId } = get();

    if (!projectId) throw new Error(i18n.t("canvas:errors.projectIdMissing"));

    set({ isInpainting: true });

    try {
      const response = await api.api["ai-images"].inpaint.$post({
        json: { projectId, prompt, imageData, maskData },
      });

      const json = await response.json();
      if (!json.success) throw new Error(i18n.t("canvas:actionBar.inpaintFailed"));

      const { image } = json.data;
      return { imageUrl: image.r2Url, imageId: image.id };
    } catch (error) {
      const errorMessage =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : i18n.t("canvas:actionBar.inpaintFailed");
      throw new Error(errorMessage);
    } finally {
      set({ isInpainting: false });
    }
  },

  upscaleImage: async (imageData: string, upscaleFactor: "x2" | "x4" = "x2") => {
    const { projectId } = get();
    if (!projectId) throw new Error(i18n.t("canvas:errors.projectIdMissing"));
    set({ isUpscaling: true });
    try {
      const response = await api.api["ai-images"].upscale.$post({
        json: { projectId, imageData, upscaleFactor },
      });
      const json = await response.json();
      if (!json.success) throw new Error(i18n.t("canvas:floatingToolbar.upscaleFailed"));
      const { image } = json.data;
      return { imageUrl: image.r2Url, imageId: image.id };
    } catch (error) {
      const msg =
        error instanceof ApiError || error instanceof Error
          ? error.message
          : i18n.t("canvas:floatingToolbar.upscaleFailed");
      throw new Error(msg);
    } finally {
      set({ isUpscaling: false });
    }
  },
  // Upload slice
  ...createUploadSlice(set, get, store),
}));
