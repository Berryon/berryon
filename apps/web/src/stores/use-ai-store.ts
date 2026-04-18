import { i18n } from "@/i18n";
import { ApiError, api } from "@/lib/api";
import { create } from "zustand";
import type { EditMode } from "./ai-store-constants";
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
  projectId: string | null;
  editMode: EditMode;
  inpaintTarget: InpaintTarget | null;
  isInpainting: boolean;
  isUpscaling: boolean;
  isRemovingBackground: boolean;
  pickRefImageMode: boolean;
  pickTargetTableId: string | null;
  pickRefImageTarget: "storyboard" | "generation" | null;
  onPickRefForGeneration: ((shapeId: string, src: string) => void) | null;
  assetStyleId: string;
  // Shape id whose info panel is currently open in view-mode. When set, the
  // floating toolbar and action bar hide so the info panel owns the screen.
  infoShapeId: string | null;

  // Computed
  isGenerating: boolean;
  generatingCount: number;

  // Actions
  setProjectId: (projectId: string) => void;
  setCurrentPrompt: (prompt: string) => void;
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
  removeBackground: (imageData: string) => Promise<{ imageUrl: string; imageId: string }>;
  openInfoPanel: (shapeId: string) => void;
  closeInfoPanel: () => void;
}

type AIStore = AIStoreCore & UploadSlice;

export const useAIStore = create<AIStore>()((set, get, store) => ({
  // Core state
  generatingTasks: new Map(),
  currentPrompt: "",
  projectId: null,
  editMode: "normal",
  inpaintTarget: null,
  isInpainting: false,
  isUpscaling: false,
  isRemovingBackground: false,
  pickRefImageMode: false,
  pickTargetTableId: null,
  pickRefImageTarget: null,
  onPickRefForGeneration: null,
  assetStyleId: "cinematic",
  infoShapeId: null,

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

  openInfoPanel: (shapeId: string) => set({ infoShapeId: shapeId }),
  closeInfoPanel: () => set({ infoShapeId: null }),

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

  removeBackground: async (imageData: string) => {
    const { projectId } = get();
    if (!projectId) throw new Error(i18n.t("canvas:errors.projectIdMissing"));
    set({ isRemovingBackground: true });
    try {
      const response = await api.api["ai-images"]["remove-background"].$post({
        json: { projectId, imageData },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(i18n.t("canvas:floatingToolbar.removeBackgroundFailed"));
      }
      const { image } = json.data;
      return { imageUrl: image.r2Url, imageId: image.id };
    } catch (error) {
      const msg =
        error instanceof ApiError || error instanceof Error
          ? error.message
          : i18n.t("canvas:floatingToolbar.removeBackgroundFailed");
      throw new Error(msg);
    } finally {
      set({ isRemovingBackground: false });
    }
  },
  // Upload slice
  ...createUploadSlice(set, get, store),
}));
