import {
  type AspectRatio,
  type GenerateImage,
  type GenerationTaskSummary,
  getImageModelConfig,
  type ImageBackground,
  type ImageSize,
  type InpaintImage,
  NANO_BANANA_3_MODEL_ID,
} from "@repo/shared";
import { useCallback, useState } from "react";
import type { Editor, TLImageShape } from "tldraw";
import { useSession } from "@/lib/auth-client";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { submitInpaintTask, uploadInpaintMask } from "@/lib/generation-task-submissions";
import { createPlaceholderShape } from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { getClosestSeedreamAspectRatio } from "./annotation-edit-utils";

export interface SubmitStudioInpaintInput {
  projectId: string;
  sourceShape: TLImageShape;
  originalImageUrl: string;
  maskBlob: Blob;
  prompt: string;
  referenceImages?: string[];
  displayPrompt?: string;
}

export interface SubmitStudioImageInput {
  projectId: string;
  sourceShape: TLImageShape;
  originalImageUrl: string;
  prompt: string;
  background?: ImageBackground;
  imageSize?: ImageSize;
  aspectRatio?: AspectRatio;
  referenceImages?: string[];
  displayPrompt?: string;
}

export interface StudioSubmissionDeps {
  promptFirstPurchase: (userId: string) => Promise<boolean>;
  getActiveProjectId: () => string | null;
  uploadMask: (projectId: string, mask: Blob) => Promise<string>;
  submitInpaint: (input: InpaintImage) => Promise<GenerationTaskSummary>;
  submitImage: (input: GenerateImage) => Promise<GenerationTaskSummary>;
  upsertTask: (task: GenerationTaskSummary) => void;
  bindTask: (task: GenerationTaskSummary, shapeId: string) => void;
  createPlaceholder: typeof createPlaceholderShape;
  placePlaceholder: typeof placePlaceholderNextToShape;
  requestSave: () => void;
}

const defaultDeps: StudioSubmissionDeps = {
  promptFirstPurchase,
  getActiveProjectId: () => useAIStore.getState().projectId,
  uploadMask: uploadInpaintMask,
  submitInpaint: submitInpaintTask,
  submitImage: (input) => useGenerationTaskStore.getState().submitImageTask(input),
  upsertTask: (task) => useGenerationTaskStore.getState().upsertTasks([task]),
  bindTask: (task, shapeId) => useGenerationTaskStore.getState().bindTask(task, shapeId),
  createPlaceholder: createPlaceholderShape,
  placePlaceholder: placePlaceholderNextToShape,
  requestSave: requestCanvasSave,
};

export function getShapeNaturalDimensions(
  editor: Editor,
  shape: TLImageShape,
): { width: number; height: number } {
  const asset = shape.props.assetId ? editor.getAsset(shape.props.assetId) : null;
  if (asset?.type === "image" && asset.props.w && asset.props.h) {
    return { width: asset.props.w, height: asset.props.h };
  }
  return { width: Math.max(1, shape.props.w), height: Math.max(1, shape.props.h) };
}

export async function runStudioInpaintSubmission(
  editor: Editor,
  userId: string,
  input: SubmitStudioInpaintInput,
  deps: StudioSubmissionDeps = defaultDeps,
): Promise<boolean> {
  if (await deps.promptFirstPurchase(userId)) return false;
  if (deps.getActiveProjectId() !== input.projectId) return false;

  const maskUrl = await deps.uploadMask(input.projectId, input.maskBlob);
  if (deps.getActiveProjectId() !== input.projectId) return false;

  const task = await deps.submitInpaint({
    projectId: input.projectId,
    imageData: input.originalImageUrl,
    maskData: maskUrl,
    prompt: input.prompt,
    ...(input.referenceImages?.length ? { referenceImages: input.referenceImages } : {}),
  });
  deps.upsertTask(task);

  const aspectRatio = `${Math.max(1, Math.round(input.sourceShape.props.w))}:${Math.max(1, Math.round(input.sourceShape.props.h))}`;
  const model = getImageModelConfig(NANO_BANANA_3_MODEL_ID);
  const shapeId = deps.createPlaceholder(editor, {
    taskId: task.id,
    outputIndex: 0,
    aspectRatio,
    modelId: model.id,
    modelName: model.name,
    prompt: input.displayPrompt ?? input.prompt,
    imageSize: "2K",
    mediaType: "image",
    source: "generating",
    position: deps.placePlaceholder(editor, input.sourceShape.id, aspectRatio),
  });

  deps.bindTask(task, shapeId);
  deps.requestSave();
  editor.selectNone();
  return true;
}

export async function runStudioImageSubmission(
  editor: Editor,
  userId: string,
  input: SubmitStudioImageInput,
  deps: StudioSubmissionDeps = defaultDeps,
): Promise<boolean> {
  if (await deps.promptFirstPurchase(userId)) return false;
  if (deps.getActiveProjectId() !== input.projectId) return false;

  const dims = getShapeNaturalDimensions(editor, input.sourceShape);
  const aspectRatio = input.aspectRatio ?? getClosestSeedreamAspectRatio(dims.width, dims.height);
  const imageSize = input.imageSize ?? "2K";
  const model = getImageModelConfig(NANO_BANANA_3_MODEL_ID);

  const task = await deps.submitImage({
    projectId: input.projectId,
    model: NANO_BANANA_3_MODEL_ID,
    prompt: input.prompt,
    aspectRatio,
    imageSize,
    numberOfImages: 1,
    referenceImages: [input.originalImageUrl, ...(input.referenceImages ?? [])],
    ...(input.background ? { background: input.background } : {}),
  });

  const shapeId = deps.createPlaceholder(editor, {
    taskId: task.id,
    outputIndex: 0,
    aspectRatio,
    modelId: model.id,
    modelName: model.name,
    prompt: input.displayPrompt ?? input.prompt,
    imageSize,
    mediaType: "image",
    source: "generating",
    position: deps.placePlaceholder(editor, input.sourceShape.id, aspectRatio),
  });

  deps.bindTask(task, shapeId);
  deps.requestSave();
  editor.selectNone();
  return true;
}

export function useStudioTaskSubmission(editor: Editor) {
  const { data: session } = useSession();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitStudioInpaint = useCallback(
    async (input: SubmitStudioInpaintInput): Promise<boolean> => {
      const userId = session?.user.id;
      if (!userId || isSubmitting) return false;
      setIsSubmitting(true);
      try {
        return await runStudioInpaintSubmission(editor, userId, input);
      } finally {
        setIsSubmitting(false);
      }
    },
    [editor, isSubmitting, session?.user.id],
  );

  const submitStudioImage = useCallback(
    async (input: SubmitStudioImageInput): Promise<boolean> => {
      const userId = session?.user.id;
      if (!userId || isSubmitting) return false;
      setIsSubmitting(true);
      try {
        return await runStudioImageSubmission(editor, userId, input);
      } finally {
        setIsSubmitting(false);
      }
    },
    [editor, isSubmitting, session?.user.id],
  );

  return { submitStudioInpaint, submitStudioImage, isSubmitting };
}
