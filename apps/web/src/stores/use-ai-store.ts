import type { GenerationTaskSummary } from "@repo/shared";
import { create } from "zustand";
import { i18n } from "@/i18n";
import { submitInpaintTask, uploadInpaintMask } from "@/lib/generation-task-submissions";
import type { EditMode } from "./ai-store-constants";
import { createUploadSlice, type UploadSlice, type UploadTask } from "./upload-slice";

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
  DEFAULT_VIDEO_RESOLUTION,
  type EditMode,
  IMAGE_MODELS,
  IMAGE_SIZES,
  type ImageModel,
  type MediaMode,
  VIDEO_ASPECT_RATIOS,
  VIDEO_MODELS,
  VIDEO_RESOLUTIONS,
  type VideoModelOption,
} from "./ai-store-constants";
export {
  MAX_CONCURRENT_UPLOADS,
  selectCanStartNewUpload,
  selectHasFailedUploads,
  selectUploadingCount,
} from "./upload-slice";
export type { UploadTask };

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
  pickRefImageMode: boolean;
  pickTargetTableId: string | null;
  pickRefImageTarget: "storyboard" | "generation" | "composer" | null;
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
  enterPickRefImageModeForGeneration: (
    callback: (shapeId: string, src: string) => void,
    target?: "generation" | "composer",
  ) => void;
  exitPickRefImageMode: () => void;
  enterInpaintMode: (shapeId: string, imageData: string) => void;
  exitInpaintMode: () => void;
  inpaintImage: (
    imageData: string,
    maskData: Blob,
    prompt: string,
  ) => Promise<GenerationTaskSummary>;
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
  setProjectId: (projectId: string) =>
    set((state) => {
      if (state.projectId === projectId) return state;
      return { projectId };
    }),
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
  enterPickRefImageModeForGeneration: (callback, target = "generation") => {
    set({
      pickRefImageMode: true,
      pickTargetTableId: null,
      pickRefImageTarget: target,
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

  inpaintImage: async (imageData: string, maskData: Blob, prompt: string) => {
    const { projectId } = get();

    if (!projectId) throw new Error(i18n.t("canvas:errors.projectIdMissing"));

    set({ isInpainting: true });

    try {
      const maskUrl = await uploadInpaintMask(projectId, maskData);
      return await submitInpaintTask({ projectId, prompt, imageData, maskData: maskUrl });
    } finally {
      set({ isInpainting: false });
    }
  },

  // Upload slice
  ...createUploadSlice(set, get, store),
}));
