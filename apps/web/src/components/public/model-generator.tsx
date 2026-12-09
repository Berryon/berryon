import {
  type AIModel,
  type AspectRatio,
  IMAGE_MODEL_REGISTRY,
  type ImageQuality,
  type ImageSize,
  type KlingLongImageLength,
  type KlingLongImageRole,
  type KlingLongImageSkill,
} from "@repo/shared";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MarketingSelect } from "@/components/ui/marketing-select";
import { ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { promptFirstPurchase } from "@/lib/first-purchase";
import {
  continueMarketingToolTask,
  estimateMarketingToolImageMicroUsd,
  generateMarketingToolImage,
  getMarketingToolTask,
  type MarketingToolTask,
  uploadMarketingToolImage,
} from "@/lib/marketing-tool-client";
import { pollTask } from "@/lib/poll-task";
import { modelGeneratorCopy } from "../../../marketing/components/marketing/marketing-model-generator-copy";
import { useMarketingToolAnalytics } from "../../../marketing/components/marketing/useMarketingToolAnalytics";
import { useMarketingToolPrompts } from "../../../marketing/components/marketing/useMarketingToolPrompts";
import { componentCopy } from "../../../marketing/data/locales/components";
import type { MarketingModelPage, MarketingPrompt } from "../../../marketing/data/schemas";
import type { MarketingLocale } from "../../../marketing/lib/i18n";
import { toLegacyCreditUnits } from "../../../marketing/lib/legacy-credit-units";
import { marketingTaskErrorMessage } from "../../../marketing/lib/marketing-task-error";
import {
  consumePendingMarketingGeneration,
  getPrimaryImageResult,
  readStorage,
  removeStorage,
  storageKey,
  writeStorage,
} from "../../../marketing/lib/marketing-tools-api";
import { extractPromptVariables } from "../../../marketing/lib/prompt-quality";
import { insertPromptToken } from "./insert-prompt-token";
import {
  appendLongImageReferences,
  type PublicLongImageReference,
  removeLongImageReference,
  trimLongImageReferences,
  uploadLongImageRequest,
} from "./long-image-public-controls";
import { ModelGeneratorFrame } from "./model-generator-frame";
import { publicMediaUiCopy } from "./public-media-copy";
import type { PublicReferenceImageItem } from "./public-reference-media-dock";

type LocalImageReference = {
  file: File;
  id: string;
  name: string;
  previewUrl: string;
};

type PreparedPrompt = {
  prompt: string;
  promptSlug: string;
};

type Props = {
  controls?: ReactNode;
  generateImage?: typeof generateMarketingToolImage;
  hidePromptExamples?: boolean;
  locale?: MarketingLocale;
  modelIds?: readonly AIModel[];
  modelId?: AIModel;
  page: Pick<MarketingModelPage, "modelId" | "route" | "slug" | "title">;
  presentation?: "default" | "pilot";
  preview?: { alt: string; src: string };
  preparePrompt?: (prompt: string) => PreparedPrompt;
  promptHint?: string;
  promptLabel?: string;
  prompts: MarketingPrompt[];
  supportedAspectRatios: readonly string[];
};

type ToolStatus = "idle" | "submitting" | "polling" | "succeeded" | "failed";
type MarketingToolTaskSummary = MarketingToolTask;
type PendingAuthAction = "generation" | "continuation";

export function ModelGenerator({
  controls,
  generateImage = generateMarketingToolImage,
  hidePromptExamples = false,
  locale = "en",
  modelIds,
  modelId,
  page,
  presentation = "default",
  preview,
  preparePrompt,
  promptHint,
  promptLabel,
  prompts,
  supportedAspectRatios,
}: Props) {
  const copy = modelGeneratorCopy[locale];
  const runnerCopy = componentCopy[locale].marketingToolRunner;
  const { data: session, isPending: sessionPending, refetch } = useSession();
  const [task, setTask] = useState<MarketingToolTaskSummary | null>(null);
  const [status, setStatus] = useState<ToolStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isContinuing, setIsContinuing] = useState(false);
  const availableModels = modelIds?.length ? modelIds : [(modelId ?? page.modelId) as AIModel];
  const [model, setModel] = useState<AIModel>(availableModels[0]);
  const activeConfig = IMAGE_MODEL_REGISTRY[model];
  const isLongImage = Boolean(activeConfig.longImage);
  const activeAspectRatios = activeConfig.supportedAspectRatios ?? supportedAspectRatios;
  const [imageSize, setImageSize] = useState<ImageSize>(
    activeConfig.supportedSizes.includes("1K") ? "1K" : activeConfig.supportedSizes[0],
  );
  const [quality, setQuality] = useState<ImageQuality>("medium");
  const [longImageSkill, setLongImageSkill] = useState<KlingLongImageSkill>("ecommerce");
  const [longImageLength, setLongImageLength] = useState<KlingLongImageLength>("medium");
  const [longImageRole, setLongImageRole] = useState<KlingLongImageRole>("style");
  const [longImageReferences, setLongImageReferences] = useState<PublicLongImageReference[]>([]);
  const [longImageReferenceError, setLongImageReferenceError] = useState<string | null>(null);
  const [imageReferences, setImageReferences] = useState<LocalImageReference[]>([]);
  const imageReferencesRef = useRef(imageReferences);
  imageReferencesRef.current = imageReferences;
  const maxReferenceImages = !isLongImage ? (activeConfig.maxReferenceImages ?? 0) : 0;
  const runnerRef = useRef<HTMLElement | null>(null);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const autoSubmittedRef = useRef(false);
  const restoredTaskRef = useRef<string | null>(null);
  const authAttemptRef = useRef(0);
  const authenticatedCloseRef = useRef(false);
  const generationRunRef = useRef(0);
  const pendingAuthActionRef = useRef<PendingAuthAction | null>(null);
  const pendingGenerationTokenRef = useRef<string | null>(null);
  const submittingRef = useRef(false);
  const mountedRef = useRef(true);
  const synchronizedPromptSlugRef = useRef<string | null>(null);
  const lastTaskKey = useMemo(() => storageKey(page.slug, "last-task-id"), [page.slug]);
  const pendingGenerateKey = useMemo(() => storageKey(page.slug, "pending-generate"), [page.slug]);
  const {
    draftKey,
    hydrated,
    prompt,
    selectPrompt,
    selectedPrompt,
    selectedPromptKey,
    selectedPromptSlug,
    setPrompt,
  } = useMarketingToolPrompts({
    pageSlug: page.slug,
    promptTextareaRef,
    prompts,
    runnerRef,
    startBlank: prompts.length === 0,
  });
  const [aspectRatio, setAspectRatio] = useState(
    getSupportedAspectRatio(getPromptAspectRatio(selectedPrompt), activeAspectRatios),
  );

  useEffect(() => {
    setAspectRatio(
      getSupportedAspectRatio(getPromptAspectRatio(selectedPrompt), activeAspectRatios),
    );
  }, [selectedPrompt, activeAspectRatios]);

  useEffect(() => {
    setImageSize(getPromptImageSize(selectedPrompt, activeConfig.supportedSizes));
  }, [selectedPrompt, activeConfig]);

  const applyModelSelection = useCallback(
    (nextModelId: AIModel, promptForRatio?: MarketingPrompt) => {
      const nextModel = IMAGE_MODEL_REGISTRY[nextModelId];
      setModel(nextModelId);
      setAspectRatio(
        getSupportedAspectRatio(
          getPromptAspectRatio(promptForRatio),
          nextModel.supportedAspectRatios,
        ),
      );
      setImageSize(getPromptImageSize(promptForRatio, nextModel.supportedSizes));
      setQuality("medium");
      const nextMaxRefs = nextModel.longImage ? 0 : (nextModel.maxReferenceImages ?? 0);
      setImageReferences((current) => {
        for (const removed of current.slice(nextMaxRefs)) URL.revokeObjectURL(removed.previewUrl);
        return current.slice(0, nextMaxRefs);
      });
    },
    [],
  );

  useEffect(() => {
    const nextModelId = selectedPrompt?.recommendedModel as AIModel | undefined;
    if (!selectedPrompt) {
      synchronizedPromptSlugRef.current = null;
      return;
    }
    if (synchronizedPromptSlugRef.current === selectedPrompt.slug) return;
    synchronizedPromptSlugRef.current = selectedPrompt.slug;
    const nextSkill = selectedPrompt.suggestedParams.longImageSkill;
    if (nextSkill === "ecommerce" || nextSkill === "webpage") setLongImageSkill(nextSkill);
    const nextLength = selectedPrompt.suggestedParams.longImageLength;
    if (nextLength === "short" || nextLength === "medium" || nextLength === "long") {
      setLongImageLength(nextLength);
    }
    if (!nextModelId || nextModelId === model || !availableModels.includes(nextModelId)) return;
    applyModelSelection(nextModelId, selectedPrompt);
  }, [applyModelSelection, availableModels, model, selectedPrompt]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      authAttemptRef.current += 1;
      generationRunRef.current += 1;
      pendingAuthActionRef.current = null;
      pendingGenerationTokenRef.current = null;
      submittingRef.current = false;
      removeStorage(pendingGenerateKey);
      for (const ref of imageReferencesRef.current) URL.revokeObjectURL(ref.previewUrl);
    };
  }, [pendingGenerateKey]);

  const isSignedIn = Boolean(session);
  const unresolvedVariables = useMemo(() => extractPromptVariables(prompt), [prompt]);
  const primaryResult = getPrimaryImageResult(task);
  const active = task?.status === "queued" || task?.status === "running";
  let promptMaxLength: number | undefined;
  if (model === "nano-banana-2.1") promptMaxLength = 4000;
  else if (isLongImage) promptMaxLength = 6000;
  const promptMinLength = model === "nano-banana-2.1" ? 3 : 1;
  const ecommerceReferencesReady =
    longImageReferences.length >= 1 && longImageReferences.length <= 3;
  const webpageReferencesReady = longImageReferences.length <= 2;
  let longImageReferencesReady = true;
  if (isLongImage && longImageSkill === "ecommerce") {
    longImageReferencesReady = ecommerceReferencesReady;
  }
  if (isLongImage && longImageSkill === "webpage") {
    longImageReferencesReady = webpageReferencesReady;
  }
  const canSubmit =
    prompt.trim().length >= promptMinLength &&
    (!promptMaxLength || prompt.trim().length <= promptMaxLength) &&
    unresolvedVariables.length === 0 &&
    longImageReferencesReady &&
    !longImageReferenceError &&
    !active &&
    status !== "submitting";
  const longImageQuote = {
    skill: longImageSkill,
    ...(longImageSkill === "ecommerce" ? { length: longImageLength } : {}),
  };
  const quotedMicroUsd = isLongImage
    ? estimateMarketingToolImageMicroUsd(
        model,
        "1:1",
        imageSize === "2K" ? "2K" : "1K",
        "medium",
        longImageReferences.length,
        longImageQuote,
      )
    : estimateMarketingToolImageMicroUsd(
        model,
        aspectRatio as AspectRatio,
        imageSize,
        quality,
        imageReferences.length,
      );
  // Public copy still says "credits" until the marketing pass; show $0.01 units.
  const credits = quotedMicroUsd === null ? null : toLegacyCreditUnits(quotedMicroUsd);
  const mediaCopy = publicMediaUiCopy[locale];
  const creditsBadge =
    typeof credits === "number" ? (
      <>
        <strong>{credits}</strong> {mediaCopy.creditsUnit}
      </>
    ) : null;
  let disabledHint: string | null = null;
  if (isLongImage && longImageSkill === "ecommerce" && !longImageReferencesReady) {
    disabledHint = mediaCopy.needLongImagePhotos;
  } else if (prompt.trim().length < promptMinLength) {
    disabledHint = mediaCopy.needPrompt;
  }
  const activeTaskId = active ? task?.id : null;
  const isPilotPresentation = presentation === "pilot";
  const { trackMarketingToolEvent, trackResultReady } = useMarketingToolAnalytics({
    isSignedIn,
    locale,
    selectedPrompt,
    toolSlug: page.slug,
  });

  const requestAuth = useCallback(
    (action: PendingAuthAction, draftPrompt = "") => {
      if (action === "generation") {
        trackMarketingToolEvent("marketing_tool_login_required", {
          promptEdited: draftPrompt.trim() !== selectedPrompt?.prompt.trim(),
          source: "model_generator",
        });
      }
      authAttemptRef.current += 1;
      generationRunRef.current += 1;
      pendingAuthActionRef.current = action;
      authenticatedCloseRef.current = false;
      autoSubmittedRef.current = false;
      submittingRef.current = false;
      if (action === "generation") {
        const pendingToken = crypto.randomUUID();
        pendingGenerationTokenRef.current = pendingToken;
        writeStorage(pendingGenerateKey, pendingToken);
        writeStorage(draftKey, draftPrompt);
        writeStorage(selectedPromptKey, selectedPromptSlug);
      } else {
        pendingGenerationTokenRef.current = null;
        removeStorage(pendingGenerateKey);
      }
      setAuthModalOpen(true);
      setError(null);
    },
    [
      draftKey,
      pendingGenerateKey,
      selectedPrompt,
      selectedPromptKey,
      selectedPromptSlug,
      trackMarketingToolEvent,
    ],
  );

  const submitGeneration = useCallback(async () => {
    const trimmedPrompt = prompt.trim();
    if (!hydrated || sessionPending || !canSubmit || !trimmedPrompt || submittingRef.current)
      return;
    if (!isSignedIn) {
      requestAuth("generation", trimmedPrompt);
      return;
    }

    submittingRef.current = true;
    pendingGenerationTokenRef.current = null;
    removeStorage(pendingGenerateKey);
    const generationRun = generationRunRef.current;
    const generation = preparePrompt
      ? preparePrompt(trimmedPrompt)
      : { prompt: trimmedPrompt, promptSlug: selectedPrompt?.slug ?? "" };
    try {
      if (await promptFirstPurchase(session!.user.id)) return;
      if (!mountedRef.current || generationRun !== generationRunRef.current) return;
      trackMarketingToolEvent("marketing_tool_generate_submit", {
        promptEdited: trimmedPrompt !== selectedPrompt?.prompt.trim(),
        source: "model_generator",
      });
      setStatus("submitting");
      setError(null);
      setTask(null);
      const longImageRequest = isLongImage
        ? await uploadLongImageRequest({
            length: longImageLength,
            references: longImageReferences,
            role: longImageRole,
            skill: longImageSkill,
          })
        : null;
      const uploadedImageRefs: string[] = [];
      if (!isLongImage && imageReferences.length > 0) {
        for (const reference of imageReferences) {
          uploadedImageRefs.push(await uploadMarketingToolImage(reference.file));
        }
      }
      const data = await generateImage({
        aspectRatio: (isLongImage ? "1:1" : aspectRatio) as AspectRatio,
        imageSize: isLongImage && imageSize !== "2K" ? "1K" : imageSize,
        model,
        prompt: generation.prompt,
        promptSlug: generation.promptSlug,
        ...(longImageRequest
          ? {
              longImage: longImageRequest.longImage,
              referenceImageUrls: longImageRequest.referenceImageUrls,
            }
          : {
              quality,
              ...(uploadedImageRefs.length > 0 ? { referenceImageUrls: uploadedImageRefs } : {}),
            }),
        toolSlug: modelIds?.length ? "model-generator" : page.slug,
      });
      if (!mountedRef.current || generationRun !== generationRunRef.current) return;
      writeStorage(lastTaskKey, data.task.id);
      setTask(data.task);
      if (data.task.status === "succeeded") setStatus("succeeded");
      else if (data.task.status === "failed" || data.task.status === "cancelled") {
        setStatus("failed");
        setError(
          marketingTaskErrorMessage(data.task, {
            failed: runnerCopy.errors.generationFailed,
            contentPolicy: runnerCopy.errors.generationContentPolicy,
          }),
        );
      } else setStatus("polling");
      removeStorage(pendingGenerateKey);
      trackMarketingToolEvent("marketing_tool_generate_accepted", {
        promptEdited: trimmedPrompt !== selectedPrompt?.prompt.trim(),
        resultCount: data.task.results?.length ?? 0,
        source: "model_generator",
        taskStatus: data.task.status,
      });
      trackResultReady(data.task, "submit");
    } catch (generationError) {
      if (!mountedRef.current || generationRun !== generationRunRef.current) return;
      if (generationError instanceof ApiError && generationError.code === "UNAUTHORIZED") {
        requestAuth("generation", trimmedPrompt);
        setStatus("idle");
        return;
      }
      trackMarketingToolEvent("marketing_tool_generate_error", {
        errorCode: generationError instanceof ApiError ? generationError.code : null,
        promptEdited: trimmedPrompt !== selectedPrompt?.prompt.trim(),
        source: "model_generator",
      });
      setStatus("failed");
      setError(
        generationError instanceof Error ? generationError.message : runnerCopy.errors.startFailed,
      );
    } finally {
      if (generationRun === generationRunRef.current) submittingRef.current = false;
    }
  }, [
    aspectRatio,
    canSubmit,
    hydrated,
    imageReferences,
    imageSize,
    isLongImage,
    isSignedIn,
    longImageLength,
    longImageReferences,
    longImageRole,
    longImageSkill,
    lastTaskKey,
    model,
    modelIds,
    page.slug,
    pendingGenerateKey,
    prompt,
    requestAuth,
    sessionPending,
    session?.user.id,
    runnerCopy.errors.generationFailed,
    runnerCopy.errors.generationContentPolicy,
    runnerCopy.errors.startFailed,
    selectedPrompt?.prompt,
    selectedPrompt?.slug,
    preparePrompt,
    quality,
    generateImage,
    trackMarketingToolEvent,
    trackResultReady,
  ]);

  useEffect(() => {
    if (
      !hydrated ||
      sessionPending ||
      !isSignedIn ||
      autoSubmittedRef.current ||
      pendingAuthActionRef.current !== "generation" ||
      (authModalOpen && !authenticatedCloseRef.current) ||
      !canSubmit
    )
      return;
    if (
      !consumePendingMarketingGeneration(pendingGenerateKey, {
        canSubmit,
        expectedToken: pendingGenerationTokenRef.current,
        ready:
          hydrated &&
          !sessionPending &&
          isSignedIn &&
          (!authModalOpen || authenticatedCloseRef.current),
      })
    )
      return;
    autoSubmittedRef.current = true;
    pendingAuthActionRef.current = null;
    pendingGenerationTokenRef.current = null;
    setAuthModalOpen(false);
    void submitGeneration();
  }, [
    authModalOpen,
    canSubmit,
    hydrated,
    isSignedIn,
    pendingGenerateKey,
    sessionPending,
    submitGeneration,
  ]);

  useEffect(() => {
    if (!hydrated || sessionPending || !isSignedIn || task || status === "submitting") return;
    if (pendingGenerationTokenRef.current && readStorage(pendingGenerateKey)) return;
    const savedTaskId = readStorage(lastTaskKey);
    if (!savedTaskId || restoredTaskRef.current === savedTaskId) return;
    restoredTaskRef.current = savedTaskId;
    let cancelled = false;
    void getMarketingToolTask(savedTaskId)
      .then((restoredTask) => {
        if (cancelled || !mountedRef.current) return;
        if (!restoredTask) {
          removeStorage(lastTaskKey);
          return;
        }
        setTask(restoredTask);
        if (restoredTask.status === "succeeded") {
          setStatus("succeeded");
          trackResultReady(restoredTask, "restore");
        } else if (restoredTask.status === "failed" || restoredTask.status === "cancelled") {
          setStatus("failed");
          setError(
            marketingTaskErrorMessage(restoredTask, {
              failed: runnerCopy.errors.generationFailed,
              contentPolicy: runnerCopy.errors.generationContentPolicy,
            }),
          );
        } else setStatus("polling");
      })
      .catch(() => {
        if (!cancelled) restoredTaskRef.current = null;
      });
    return () => {
      cancelled = true;
    };
  }, [
    hydrated,
    isSignedIn,
    lastTaskKey,
    pendingGenerateKey,
    runnerCopy.errors.generationFailed,
    runnerCopy.errors.generationContentPolicy,
    sessionPending,
    status,
    task,
    trackResultReady,
  ]);

  useEffect(() => {
    if (!activeTaskId) return;
    return pollTask(
      () => getMarketingToolTask(activeTaskId),
      (nextTask) => {
        if (!nextTask || !mountedRef.current) return;
        setTask(nextTask);
        trackResultReady(nextTask, "poll");
        if (nextTask.status === "succeeded") {
          setStatus("succeeded");
        } else if (nextTask.status === "failed" || nextTask.status === "cancelled") {
          setStatus("failed");
          setError(
            marketingTaskErrorMessage(nextTask, {
              failed: runnerCopy.errors.generationFailed,
              contentPolicy: runnerCopy.errors.generationContentPolicy,
            }),
          );
        } else setStatus("polling");
      },
      (pollError) => {
        if (!mountedRef.current) return;
        setStatus("failed");
        setError(pollError instanceof Error ? pollError.message : runnerCopy.errors.refreshFailed);
      },
    );
  }, [
    activeTaskId,
    runnerCopy.errors.generationFailed,
    runnerCopy.errors.generationContentPolicy,
    runnerCopy.errors.refreshFailed,
    trackResultReady,
  ]);

  const continueInCanvas = useCallback(
    async (afterAuthentication = false) => {
      if (!task || !primaryResult) return;
      const generationRun = generationRunRef.current;
      if (!afterAuthentication) {
        trackMarketingToolEvent("marketing_tool_continue_canvas_click", {
          resultCount: task.results?.length ?? 0,
          source: "result_panel",
          taskStatus: task.status,
        });
      }
      setIsContinuing(true);
      setError(null);
      try {
        const data = await continueMarketingToolTask(task.id, primaryResult.mediaId);
        if (!mountedRef.current || generationRun !== generationRunRef.current) return;
        trackMarketingToolEvent("marketing_tool_continue_canvas", {
          resultCount: task.results?.length ?? 0,
          source: "result_panel",
          taskStatus: task.status,
        });
        window.location.href = data.canvasUrl;
      } catch (continueError) {
        if (!mountedRef.current || generationRun !== generationRunRef.current) return;
        if (
          !afterAuthentication &&
          continueError instanceof ApiError &&
          continueError.code === "UNAUTHORIZED"
        ) {
          requestAuth("continuation");
        } else {
          trackMarketingToolEvent("marketing_tool_continue_canvas_error", {
            errorCode: continueError instanceof ApiError ? continueError.code : null,
            source: "result_panel",
            taskStatus: task.status,
          });
          setError(
            continueError instanceof Error
              ? continueError.message
              : runnerCopy.errors.openCanvasFailed,
          );
        }
        setIsContinuing(false);
      }
    },
    [primaryResult, requestAuth, runnerCopy.errors.openCanvasFailed, task, trackMarketingToolEvent],
  );

  const handleContinue = () => {
    void continueInCanvas();
  };

  const handleAuthenticated = useCallback(async () => {
    const attempt = authAttemptRef.current;
    const action = pendingAuthActionRef.current;
    await refetch?.();
    if (!mountedRef.current || attempt !== authAttemptRef.current) return;
    authenticatedCloseRef.current = true;
    trackMarketingToolEvent("marketing_tool_authenticated", { source: "auth_modal" });
    if (action === "continuation") {
      pendingAuthActionRef.current = null;
      await continueInCanvas(true);
    }
  }, [continueInCanvas, refetch, trackMarketingToolEvent]);

  const handleAuthOpenChange = useCallback(
    (open: boolean) => {
      setAuthModalOpen(open);
      if (!open) {
        authAttemptRef.current += 1;
        if (!authenticatedCloseRef.current) {
          generationRunRef.current += 1;
          pendingAuthActionRef.current = null;
          pendingGenerationTokenRef.current = null;
          autoSubmittedRef.current = false;
          removeStorage(pendingGenerateKey);
        }
      }
    },
    [pendingGenerateKey],
  );

  const handlePromptSelect = (slug: string) => {
    const nextPrompt = selectPrompt(slug);
    if (!nextPrompt) return;
    trackMarketingToolEvent(
      "marketing_tool_prompt_select",
      { source: "preset_select" },
      nextPrompt,
    );
  };

  const changeLongImageSkill = (nextSkill: KlingLongImageSkill) => {
    setLongImageSkill(nextSkill);
    setLongImageReferenceError(null);
    setLongImageReferences((current) => trimLongImageReferences(current, nextSkill));
    const matchingPrompt = prompts.find(
      (item) => item.suggestedParams.longImageSkill === nextSkill,
    );
    if (matchingPrompt && matchingPrompt.slug !== selectedPromptSlug) {
      handlePromptSelect(matchingPrompt.slug);
    }
  };

  const addImageReferenceFiles = (files: readonly File[]) => {
    if (maxReferenceImages <= 0 || files.length === 0) return;
    setImageReferences((current) => {
      const remaining = Math.max(0, maxReferenceImages - current.length);
      if (remaining === 0) return current;
      const next = [...current];
      for (const file of files.slice(0, remaining)) {
        if (!file.type.startsWith("image/")) continue;
        next.push({
          file,
          id: crypto.randomUUID(),
          name: file.name,
          previewUrl: URL.createObjectURL(file),
        });
      }
      return next;
    });
  };

  const deleteImageReference = (id: string) => {
    setImageReferences((current) => {
      const removed = current.find((item) => item.id === id);
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return current.filter((item) => item.id !== id);
    });
  };

  const insertMentionIntoPrompt = (token: string) => {
    const textarea = promptTextareaRef.current;
    const selection =
      textarea &&
      typeof textarea.selectionStart === "number" &&
      typeof textarea.selectionEnd === "number"
        ? { end: textarea.selectionEnd, start: textarea.selectionStart }
        : null;
    const { nextCursor, nextPrompt } = insertPromptToken(prompt, token, selection);
    setPrompt(nextPrompt);
    if (textarea) {
      window.requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(nextCursor, nextCursor);
      });
    }
  };

  const deleteLongImageReference = (id: string) => {
    setLongImageReferences((current) => removeLongImageReference(current, id));
    setLongImageReferenceError(null);
  };

  const addLongImageFiles = async (list: FileList | readonly File[] | null) => {
    if (!copy.longImage) return;
    const next = await appendLongImageReferences({
      files: list,
      messages: copy.longImage,
      references: longImageReferences,
      skill: longImageSkill,
    });
    setLongImageReferenceError(next.error);
    setLongImageReferences([...next.references]);
  };

  if (!aspectRatio) return null;
  const configuredSelectedPrompt =
    selectedPrompt && prompts.some((item) => item.slug === selectedPrompt.slug)
      ? selectedPrompt
      : undefined;

  const imageReferenceItems: PublicReferenceImageItem[] = imageReferences.map((item, index) => ({
    id: item.id,
    mentionToken: `@image${index + 1}`,
    name: item.name,
    previewUrl: item.previewUrl,
  }));

  const parameterCount =
    Number(!isLongImage) +
    Number(activeConfig.supportedSizes.length > 1) +
    Number(Boolean(activeConfig.supportsQuality));
  let parameterGridCols = "grid-cols-2";
  if (parameterCount === 1) parameterGridCols = "grid-cols-1";
  else if (parameterCount >= 3) parameterGridCols = "grid-cols-3";

  const aspectAndCredits =
    parameterCount > 0 ? (
      <div className={`grid ${parameterGridCols} gap-2.5 text-sm`}>
        {isLongImage ? null : (
          <label className="grid min-w-0 gap-1.5" htmlFor={`${page.slug}-aspect-ratio`}>
            <span className="text-muted-foreground text-xs">{copy.aspectRatio}</span>
            <MarketingSelect
              id={`${page.slug}-aspect-ratio`}
              onValueChange={setAspectRatio}
              options={activeAspectRatios.map((ratio) => ({ label: ratio, value: ratio }))}
              value={aspectRatio}
            />
          </label>
        )}
        {activeConfig.supportedSizes.length > 1 ? (
          <label className="grid min-w-0 gap-1.5" htmlFor={`${page.slug}-image-size`}>
            <span className="text-muted-foreground text-xs">{copy.resolution}</span>
            <MarketingSelect
              id={`${page.slug}-image-size`}
              onValueChange={(value) => setImageSize(value as ImageSize)}
              options={activeConfig.supportedSizes.map((size) => ({ label: size, value: size }))}
              value={imageSize}
            />
          </label>
        ) : null}
        {activeConfig.supportsQuality ? (
          <label className="grid min-w-0 gap-1.5" htmlFor={`${page.slug}-quality`}>
            <span className="text-muted-foreground text-xs">{copy.quality}</span>
            <MarketingSelect
              id={`${page.slug}-quality`}
              onValueChange={(value) => setQuality(value as ImageQuality)}
              options={(["low", "medium", "high"] as const).map((value) => ({
                label: value,
                value,
              }))}
              value={quality}
            />
          </label>
        ) : null}
      </div>
    ) : null;

  return (
    <ModelGeneratorFrame
      active={active}
      addImageReferenceFiles={addImageReferenceFiles}
      addLongImageFiles={addLongImageFiles}
      applyModelSelection={applyModelSelection}
      aspectAndCredits={aspectAndCredits}
      aspectRatio={aspectRatio}
      authModalOpen={authModalOpen}
      availableModels={availableModels}
      canSubmit={canSubmit}
      changeLongImageSkill={changeLongImageSkill}
      controls={controls}
      copy={copy}
      creditsBadge={creditsBadge}
      deleteImageReference={deleteImageReference}
      deleteLongImageReference={deleteLongImageReference}
      disabledHint={disabledHint}
      error={error}
      handleAuthenticated={handleAuthenticated}
      handleAuthOpenChange={handleAuthOpenChange}
      handleContinue={handleContinue}
      handlePromptSelect={handlePromptSelect}
      hidePromptExamples={hidePromptExamples}
      hydrated={hydrated}
      imageReferences={imageReferenceItems}
      imageSize={imageSize}
      insertMentionIntoPrompt={insertMentionIntoPrompt}
      isContinuing={isContinuing}
      isLongImage={isLongImage}
      isPilotPresentation={isPilotPresentation}
      isSignedIn={isSignedIn}
      locale={locale}
      longImageLength={longImageLength}
      longImageReferenceError={longImageReferenceError}
      longImageReferences={longImageReferences}
      longImageRole={longImageRole}
      longImageSkill={longImageSkill}
      maxReferenceImages={maxReferenceImages}
      model={model}
      page={page}
      preview={preview}
      primaryResult={primaryResult}
      prompt={prompt}
      promptHint={promptHint}
      promptLabel={promptLabel}
      promptMaxLength={promptMaxLength}
      promptMinLength={promptMinLength}
      promptTextareaRef={promptTextareaRef}
      prompts={prompts}
      runnerCopy={runnerCopy}
      runnerRef={runnerRef}
      selectedPrompt={configuredSelectedPrompt}
      selectedPromptSlug={selectedPromptSlug}
      sessionPending={sessionPending}
      setLongImageLength={setLongImageLength}
      setLongImageRole={setLongImageRole}
      setPrompt={setPrompt}
      status={status}
      submitGeneration={submitGeneration}
      task={task}
      unresolvedVariables={unresolvedVariables}
    />
  );
}

function getPromptAspectRatio(prompt: MarketingPrompt | undefined) {
  const raw = prompt?.suggestedParams.aspectRatio ?? prompt?.aspectRatio;
  return typeof raw === "string" ? raw.replace(/\s*\/\s*/g, ":") : "1:1";
}

function getSupportedAspectRatio(aspectRatio: string, supportedAspectRatios: readonly string[]) {
  return supportedAspectRatios.includes(aspectRatio)
    ? aspectRatio
    : (supportedAspectRatios[0] ?? "1:1");
}

function getPromptImageSize(
  prompt: MarketingPrompt | undefined,
  supportedSizes: readonly ImageSize[],
): ImageSize {
  const size = prompt?.suggestedParams.imageSize as ImageSize | undefined;
  if (size && supportedSizes.includes(size)) return size;
  return supportedSizes.includes("1K") ? "1K" : supportedSizes[0];
}
