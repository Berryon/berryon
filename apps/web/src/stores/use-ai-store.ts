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
  MAX_CONCURRENT_TASKS,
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
  MAX_CONCURRENT_TASKS,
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

interface GeneratedImage {
  id: string;
  imageUrl: string;
  prompt: string;
  modelId: string;
  createdAt: number;
}

interface GenerateResult {
  images: Array<{ imageUrl: string; imageId: string }>;
}

interface AIStoreCore {
  // State
  generatingTasks: Map<string, GeneratingTask>;
  generatedImages: GeneratedImage[];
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
  assetStyleId: string;
  // Video state
  mediaMode: MediaMode;
  currentVideoModel: VideoModelOption;
  videoAspectRatio: VideoAspectRatio;
  videoDuration: number;

  // Computed
  isGenerating: boolean;
  canStartNewTask: boolean;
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
  startGenerating: (taskId: string, shapeId: string, prompt: string) => void;
  completeGenerating: (taskId: string, imageUrl: string, imageId: string) => void;
  failGenerating: (taskId: string) => void;
  generateImage: (
    prompt: string,
    referenceImages?: string[],
  ) => Promise<{
    taskId: string;
    imageUrl: string;
    imageId: string;
  }>;
  generateImages: (prompt: string, referenceImages?: string[]) => Promise<GenerateResult>;
  generateVideo: (
    prompt: string,
    referenceImage?: string,
  ) => Promise<{ videoUrl: string; videoId: string }>;
  enterPickRefImageMode: (tableId: string) => void;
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
  clearHistory: () => void;
}

type AIStore = AIStoreCore & UploadSlice;

export const useAIStore = create<AIStore>()((set, get, store) => ({
  // Core state
  generatingTasks: new Map(),
  generatedImages: [],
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
  get canStartNewTask() {
    return get().generatingTasks.size < MAX_CONCURRENT_TASKS;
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
    // Reset aspect ratio if current selection is not supported by the new model
    if (!model.supportedAspectRatios.includes(state.aspectRatio)) {
      updates.aspectRatio = "1:1";
    }
    // Reset image size if current selection is not supported by the new model
    if (!model.supportedSizes.includes(state.imageSize)) {
      updates.imageSize = "1K";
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
  startGenerating: (taskId: string, shapeId: string, prompt: string) => {
    const { currentModel, aspectRatio, imageSize } = get();
    const task: GeneratingTask = {
      id: taskId,
      shapeId,
      prompt,
      modelId: currentModel.id,
      modelName: currentModel.name,
      aspectRatio,
      imageSize,
      startedAt: Date.now(),
    };

    set((state) => {
      const newTasks = new Map(state.generatingTasks);
      newTasks.set(taskId, task);
      return { generatingTasks: newTasks };
    });
  },

  completeGenerating: (taskId: string, imageUrl: string, imageId: string) => {
    const task = get().generatingTasks.get(taskId);
    if (!task) return;

    const image: GeneratedImage = {
      id: imageId,
      imageUrl,
      prompt: task.prompt,
      modelId: task.modelId,
      createdAt: Date.now(),
    };

    set((state) => {
      const newTasks = new Map(state.generatingTasks);
      newTasks.delete(taskId);
      return {
        generatingTasks: newTasks,
        generatedImages: [image, ...state.generatedImages],
      };
    });
  },

  failGenerating: (taskId: string) => {
    set((state) => {
      const newTasks = new Map(state.generatingTasks);
      newTasks.delete(taskId);
      return { generatingTasks: newTasks };
    });
  },

  generateImage: async (prompt: string, referenceImages?: string[]) => {
    const { currentModel, aspectRatio, imageSize, canStartNewTask, projectId } = get();

    if (!projectId) throw new Error(i18n.t("canvas:errors.projectIdMissing"));
    if (!canStartNewTask) {
      throw new Error(i18n.t("canvas:errors.maxConcurrentImages", { count: MAX_CONCURRENT_TASKS }));
    }

    const taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const response = await api.api["ai-images"].generate.$post({
        json: {
          projectId,
          prompt,
          model: currentModel.id,
          aspectRatio,
          imageSize,
          referenceImages,
        },
      });

      const json = await response.json();
      if (!json.success) throw new Error(i18n.t("canvas:actionBar.generateFailed"));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = json.data as any;
      const image = data.image as { r2Url: string; id: string };
      return { taskId, imageUrl: image.r2Url, imageId: image.id };
    } catch (error) {
      const errorMessage =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : i18n.t("canvas:actionBar.generateFailed");
      throw new Error(errorMessage);
    }
  },

  generateImages: async (prompt: string, referenceImages?: string[]) => {
    const { currentModel, aspectRatio, imageSize, numberOfImages, canStartNewTask, projectId } =
      get();

    if (!projectId) throw new Error(i18n.t("canvas:errors.projectIdMissing"));
    if (!canStartNewTask) {
      throw new Error(i18n.t("canvas:errors.maxConcurrentImages", { count: MAX_CONCURRENT_TASKS }));
    }

    try {
      const response = await api.api["ai-images"].generate.$post({
        json: {
          projectId,
          prompt,
          model: currentModel.id,
          aspectRatio,
          imageSize,
          numberOfImages,
          referenceImages,
        },
      });

      const json = await response.json();
      if (!json.success) throw new Error(i18n.t("canvas:actionBar.generateFailed"));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = json.data as any;
      if ("images" in data && Array.isArray(data.images)) {
        return {
          images: data.images.map((img: { r2Url: string; id: string }) => ({
            imageUrl: img.r2Url,
            imageId: img.id,
          })),
        };
      }
      const image = data.image as { r2Url: string; id: string };
      return { images: [{ imageUrl: image.r2Url, imageId: image.id }] };
    } catch (error) {
      const errorMessage =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : i18n.t("canvas:actionBar.generateFailed");
      throw new Error(errorMessage);
    }
  },

  generateVideo: async (prompt: string, referenceImage?: string) => {
    const { currentVideoModel, videoAspectRatio, videoDuration, canStartNewTask, projectId } =
      get();

    if (!projectId) throw new Error(i18n.t("canvas:errors.projectIdMissing"));
    if (!canStartNewTask) {
      throw new Error(i18n.t("canvas:errors.maxConcurrentTasks", { count: MAX_CONCURRENT_TASKS }));
    }

    try {
      const response = await api.api["ai-images"].video.$post({
        json: {
          projectId,
          prompt,
          model: currentVideoModel.id,
          aspectRatio: videoAspectRatio,
          duration: videoDuration,
          referenceImage,
        },
      });

      const json = await response.json();
      if (!json.success) throw new Error(i18n.t("canvas:actionBar.generateVideoFailed"));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = json.data as any;
      const video = data.video as { r2Url: string; id: string };
      return { videoUrl: video.r2Url, videoId: video.id };
    } catch (error) {
      const errorMessage =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : i18n.t("canvas:actionBar.generateVideoFailed");
      throw new Error(errorMessage);
    }
  },

  enterPickRefImageMode: (tableId: string) => {
    set({ pickRefImageMode: true, pickTargetTableId: tableId });
  },
  exitPickRefImageMode: () => {
    set({ pickRefImageMode: false, pickTargetTableId: null });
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

  clearHistory: () => set({ generatedImages: [] }),
  // Upload slice
  ...createUploadSlice(set, get, store),
}));
