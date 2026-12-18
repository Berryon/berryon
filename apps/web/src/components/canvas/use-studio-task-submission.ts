import {
  type AspectRatio,
  type GenerateImage,
  type GenerationTaskSummary,
  type ImageBackground,
  type ImageSize,
  type InpaintImage,
  NANO_BANANA_3_MODEL_ID,
} from "@repo/shared";
import { useCallback, useRef, useState } from "react";
import type { Editor, TLImageShape } from "tldraw";
import { i18n } from "@/i18n";
import { useSession } from "@/lib/auth-client";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { submitInpaintTask, uploadInpaintMask } from "@/lib/generation-task-submissions";
import { createPlaceholderShape } from "@/lib/image-assets";
import { createImageEditGuard } from "@/lib/image-edit-target";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { getClosestSeedreamAspectRatio } from "./annotation-edit-utils";
import { resolveShapeNaturalDimensions } from "./studio-mask-utils";

export interface SubmitStudioInpaintInput {
  approvedMicroUsd?: number;
  projectId: string;
  sourceShape: TLImageShape;
  originalImageUrl: string;
  buildMask: () => Promise<Blob | null>;
  prompt: string;
  referenceImages?: string[];
  displayPrompt?: string;
  toolName?: string;
}

export interface SubmitStudioImageInput {
  approvedMicroUsd?: number;
  projectId: string;
  sourceShape: TLImageShape;
  originalImageUrl: string;
  prompt: string;
  background?: ImageBackground;
  imageSize?: ImageSize;
  aspectRatio?: AspectRatio;
  referenceImages?: string[];
  prepareReferenceImages?: () => Promise<string[]>;
  displayPrompt?: string;
  toolName?: string;
}

export interface StudioSubmissionDeps {
  promptFirstPurchase: (userId: string) => Promise<boolean>;
  getActiveProjectId: () => string | null;
  uploadMask: (projectId: string, mask: Blob) => Promise<string>;
  submitInpaint: (input: InpaintImage, approvedMicroUsd?: number) => Promise<GenerationTaskSummary>;
  submitImage: (input: GenerateImage, approvedMicroUsd?: number) => Promise<GenerationTaskSummary>;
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
  submitInpaint: (input, approvedMicroUsd) => submitInpaintTask(input, undefined, approvedMicroUsd),
  submitImage: (input, approvedMicroUsd) =>
    useGenerationTaskStore.getState().submitImageTask(input, approvedMicroUsd),
  upsertTask: (task) => useGenerationTaskStore.getState().upsertTasks([task]),
  bindTask: (task, shapeId) => useGenerationTaskStore.getState().bindTask(task, shapeId),
  createPlaceholder: createPlaceholderShape,
  placePlaceholder: placePlaceholderNextToShape,
  requestSave: requestCanvasSave,
};

export const getShapeNaturalDimensions = resolveShapeNaturalDimensions;

function resolveStudioToolLabel(toolName?: string): string {
  if (toolName) return toolName;
  return i18n.isInitialized
    ? i18n.t("canvas:studio.title", { defaultValue: "Studio edit" })
    : "Studio edit";
}

export async function runStudioInpaintSubmission(
  editor: Editor,
  userId: string,
  input: SubmitStudioInpaintInput,
  deps: StudioSubmissionDeps = defaultDeps,
): Promise<boolean> {
  const isActive = createImageEditGuard(
    editor,
    input.sourceShape.id,
    input.projectId,
    deps.getActiveProjectId,
  );
  if (!isActive() || (await deps.promptFirstPurchase(userId))) return false;
  if (!isActive()) return false;

  const maskBlob = await input.buildMask();
  if (!maskBlob) return false;
  if (!isActive()) return false;

  const maskUrl = await deps.uploadMask(input.projectId, maskBlob);
  if (!isActive()) return false;

  const task = await deps.submitInpaint(
    {
      projectId: input.projectId,
      imageData: input.originalImageUrl,
      maskData: maskUrl,
      prompt: input.prompt,
      ...(input.referenceImages?.length ? { referenceImages: input.referenceImages } : {}),
    },
    input.approvedMicroUsd,
  );
  deps.upsertTask(task);

  if (!isActive()) return false;

  const dims = resolveShapeNaturalDimensions(editor, input.sourceShape);
  const aspectRatio = `${dims.width}:${dims.height}`;
  const shapeId = deps.createPlaceholder(editor, {
    taskId: task.id,
    outputIndex: 0,
    aspectRatio,
    modelId: NANO_BANANA_3_MODEL_ID,
    modelName: resolveStudioToolLabel(input.toolName),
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
  const isActive = createImageEditGuard(
    editor,
    input.sourceShape.id,
    input.projectId,
    deps.getActiveProjectId,
  );
  if (!isActive() || (await deps.promptFirstPurchase(userId))) return false;
  if (!isActive()) return false;

  const extraRefs = input.prepareReferenceImages
    ? await input.prepareReferenceImages()
    : (input.referenceImages ?? []);
  if (!isActive()) return false;

  const dims = resolveShapeNaturalDimensions(editor, input.sourceShape);
  const aspectRatio = input.aspectRatio ?? getClosestSeedreamAspectRatio(dims.width, dims.height);
  const imageSize = input.imageSize ?? "2K";

  const task = await deps.submitImage(
    {
      projectId: input.projectId,
      model: NANO_BANANA_3_MODEL_ID,
      prompt: input.prompt,
      aspectRatio,
      imageSize,
      numberOfImages: 1,
      referenceImages: [input.originalImageUrl, ...extraRefs],
      ...(input.background ? { background: input.background } : {}),
    },
    input.approvedMicroUsd,
  );

  if (!isActive()) return false;

  const shapeId = deps.createPlaceholder(editor, {
    taskId: task.id,
    outputIndex: 0,
    aspectRatio,
    modelId: NANO_BANANA_3_MODEL_ID,
    modelName: resolveStudioToolLabel(input.toolName),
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

/** Synchronous mutex controller shared across inpaint and image submissions (prevents double-Enter races). */
export function createStudioSubmissionMutex(
  editorOrGetter: Editor | (() => Editor),
  getUserId: () => string | undefined,
  depsOrGetter: StudioSubmissionDeps | (() => StudioSubmissionDeps) = defaultDeps,
  onSubmittingChange?: (submitting: boolean) => void,
) {
  let inFlight = false;
  const resolveEditor = () =>
    typeof editorOrGetter === "function" ? editorOrGetter() : editorOrGetter;
  const resolveDeps = () => (typeof depsOrGetter === "function" ? depsOrGetter() : depsOrGetter);

  const submitStudioInpaint = async (input: SubmitStudioInpaintInput): Promise<boolean> => {
    const userId = getUserId();
    if (!userId || inFlight) return false;
    inFlight = true;
    onSubmittingChange?.(true);
    try {
      return await runStudioInpaintSubmission(resolveEditor(), userId, input, resolveDeps());
    } finally {
      inFlight = false;
      onSubmittingChange?.(false);
    }
  };

  const submitStudioImage = async (input: SubmitStudioImageInput): Promise<boolean> => {
    const userId = getUserId();
    if (!userId || inFlight) return false;
    inFlight = true;
    onSubmittingChange?.(true);
    try {
      return await runStudioImageSubmission(resolveEditor(), userId, input, resolveDeps());
    } finally {
      inFlight = false;
      onSubmittingChange?.(false);
    }
  };

  return { submitStudioInpaint, submitStudioImage };
}

export function useStudioTaskSubmission(editor: Editor, deps: StudioSubmissionDeps = defaultDeps) {
  const { data: session } = useSession();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const latestRef = useRef({ editor, userId: session?.user.id, deps });
  latestRef.current = { editor, userId: session?.user.id, deps };

  const mutexRef = useRef<ReturnType<typeof createStudioSubmissionMutex> | null>(null);
  if (!mutexRef.current) {
    mutexRef.current = createStudioSubmissionMutex(
      () => latestRef.current.editor,
      () => latestRef.current.userId,
      () => latestRef.current.deps,
      setIsSubmitting,
    );
  }

  const submitStudioInpaint = useCallback(
    (input: SubmitStudioInpaintInput) => mutexRef.current!.submitStudioInpaint(input),
    [],
  );
  const submitStudioImage = useCallback(
    (input: SubmitStudioImageInput) => mutexRef.current!.submitStudioImage(input),
    [],
  );

  return { submitStudioInpaint, submitStudioImage, isSubmitting };
}
