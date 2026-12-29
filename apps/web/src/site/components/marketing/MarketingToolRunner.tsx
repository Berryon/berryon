import {
  type AIModel,
  type AspectRatio,
  isBackgroundDirection,
  LOGO_MODELS,
  type ThumbnailOptions,
  type ThumbnailRatio,
} from "@repo/shared";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { GenerationVerificationTimeoutError } from "@/components/auth/turnstile-widget";
import { type CompactPresentation, CompactTool } from "@/components/home-tools/compact-tool";
import { submitCompactImage } from "@/components/home-tools/compact-tool-submission";
import { BackgroundDirection } from "@/components/home-tools/tool-options";
import { ApiError } from "@/lib/api";
import { getCurrentUserId, useSession } from "@/lib/auth-client";
import { isBillingEnabled } from "@/lib/billing-display";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { ensureAppGenerationClearance } from "@/lib/generation-command-headers";
import {
  continueMarketingToolTask,
  estimateMarketingToolImageMicroUsd,
  generateMarketingToolImage,
  uploadMarketingToolImage,
} from "@/lib/marketing-tool-client";
import { useQuoteRuntime } from "@/lib/pricing-tariffs-client";
import type { MarketingPrompt, MarketingToolPage } from "../../data";
import { futureArtSlug } from "../../data/future-art";
import { isFixedStyleMarketingTool } from "../../data/internal-tool-prompts";
import { accountCopy } from "../../data/locales/account";
import { componentCopy } from "../../data/locales/components";
import { futureArtRunnerCopy } from "../../data/locales/future-art";
import { thumbnailCopy } from "../../data/locales/thumbnail";
import { retroPosterSlug } from "../../data/retro-geometric-poster";
import { formatQuoteUsd } from "../../lib/format-usd";
import { DEFAULT_LOCALE, getLocalizedPath, type MarketingLocale } from "../../lib/i18n";
import { buildLaunchIntentUrl } from "../../lib/launch-intent";
import { trackFirstCreationEvent } from "../../lib/marketing-analytics";
import { marketingTaskErrorMessage } from "../../lib/marketing-task-error";
import {
  ACTIVE_TASK_STATUSES,
  canReplaceMarketingToolReference,
  consumePendingMarketingGeneration,
  getPrimaryImageResult,
  getPromptAspectRatio,
  getTaskAspectRatio,
  getTaskModelId,
  readStorage,
  removeStorage,
  storageKey,
  TERMINAL_TASK_STATUSES,
  toCssAspectRatio,
  writeStorage,
} from "../../lib/marketing-tools-api";
import { extractPromptVariables } from "../../lib/prompt-quality";
import { useMarketingSubmission } from "./future-art-submission";
import { MarketingAuthModal } from "./MarketingAuthModal";
import { MarketingToolComposer } from "./MarketingToolComposer";
import { MarketingToolHistory } from "./MarketingToolHistory";
import { getMarketingModelRoute } from "./marketing-model-routing";
import { type ReferenceImageState, readReferenceImageFile } from "./marketing-tool-reference-image";
import {
  buildSelectedToolPrompt,
  readPromptSlugFromHash,
  useRunnerPreset,
} from "./marketing-tool-runner-helpers";
import type { FutureArtTextRatio } from "./marketing-tool-runner-types";
import { ThumbnailControls } from "./ThumbnailControls";
import { useMarketingTaskPolling, useOwnedMarketingTask } from "./useMarketingTaskPolling";
import { useMarketingToolAnalytics } from "./useMarketingToolAnalytics";
import { useMarketingToolPrompts } from "./useMarketingToolPrompts";
import { useRestoreMarketingTask } from "./useRestoreMarketingTask";

type Props = {
  locale?: MarketingLocale;
  page: Pick<
    MarketingToolPage,
    "slug" | "title" | "description" | "requiresReferenceImage" | "primaryKeyword"
  >;
  compact?: CompactPresentation;
  presentation?: "default" | "model";
  prompts: MarketingPrompt[];
  showHeader?: boolean;
  titleLevel?: "h1" | "h2";
  referenceExamples?: readonly { src: string; label: string; promptSlug: string }[];
  onPrimaryResultReady?: (url: string) => void;
};
type ToolStatus = "idle" | "submitting" | "polling" | "succeeded" | "failed";
export function MarketingToolRunner({
  compact,
  locale = DEFAULT_LOCALE,
  page,
  presentation = "default",
  prompts,
  showHeader = true,
  titleLevel = "h1",
  referenceExamples,
  onPrimaryResultReady,
}: Props) {
  const copy = componentCopy[locale].marketingToolRunner;
  const quoteRuntime = useQuoteRuntime();
  const [status, setStatus] = useState<ToolStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isContinuing, setIsContinuing] = useState(false);
  const [referenceImage, setReferenceImage] = useState<ReferenceImageState | null>(null);
  const [referenceImageError, setReferenceImageError] = useState<string | null>(null);
  const { data: sessionData, isPending: sessionPending, refetch } = useSession();
  const userId = sessionData?.user.id;
  const { task, setTask, updateTask, signedOutTaskId } = useOwnedMarketingTask(userId);
  const isBackgroundChanger = page.slug === "ai-background-changer";
  const isFutureArt = page.slug === futureArtSlug;
  const isLogoGenerator = page.slug === "ai-logo-generator";
  const isThumbnail = page.slug === "ai-thumbnail-generator";
  const [thumbnail, setThumbnail] = useState<ThumbnailOptions>({
    style: "editorial",
    headline: "",
    mode: "create",
  });
  const [futureArtRatio, setFutureArtRatio] = useState<FutureArtTextRatio>("1:1");
  const [thumbnailRatio, setThumbnailRatio] = useState<ThumbnailRatio>("16:9");
  const thumbnailMicroUsd =
    isBillingEnabled() && isThumbnail
      ? estimateMarketingToolImageMicroUsd(
          "gpt-image-2.6-flare",
          thumbnailRatio,
          "1K",
          "medium",
          referenceImage ? 1 : 0,
        )
      : null;
  const [logoModel, setLogoModel] = useState<AIModel>(LOGO_MODELS[0]);
  const isAutomaticWatermarkTool = page.slug === "ai-watermark-remover";
  const isFixedStyleTool = isFixedStyleMarketingTool(page.slug);
  const isInternalPromptTool = isAutomaticWatermarkTool || isFixedStyleTool;
  const submittingRef = useRef(false);
  const referenceLoadAttempt = useRef(0);
  const referenceMounted = useRef(true);
  useEffect(() => {
    referenceMounted.current = true;
    return () => {
      referenceMounted.current = false;
      referenceLoadAttempt.current += 1;
    };
  }, []);
  const [loadingReference, setLoadingReference] = useState(false);
  const referenceSelectionAllowed = useRef(true);

  const authenticatedCloseRef = useRef(false);
  const pendingGenerateAttemptRef = useRef<string | null>(null);
  const runnerRef = useRef<HTMLElement | null>(null);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recoveryTool =
    page.slug === futureArtSlug || page.slug === retroPosterSlug ? page.slug : undefined;
  const owner = recoveryTool ? userId : undefined;
  const legacyTaskKey = storageKey(page.slug, "last-task-id");
  const lastTaskKey = userId ? storageKey(page.slug, `last-task-id:${userId}`) : legacyTaskKey;
  const recovery = useMarketingSubmission(
    recoveryTool,
    owner,
    lastTaskKey,
    futureArtRunnerCopy[locale].storageUnavailable,
  );
  const priorOwner = useRef(userId);
  useEffect(() => {
    const previous = priorOwner.current;
    priorOwner.current = userId;
    if (!previous || previous === userId) return;
    referenceLoadAttempt.current += 1;
    setReferenceImage(null);
    setReferenceImageError(null);
    setLoadingReference(false);
    setStatus("idle");
    setError(null);
  }, [userId]);
  const pendingGenerateKey = useMemo(() => storageKey(page.slug, "pending-generate"), [page.slug]);
  useEffect(
    () => () => {
      removeStorage(pendingGenerateKey);
      pendingGenerateAttemptRef.current = null;
    },
    [pendingGenerateKey],
  );
  const {
    availablePrompts,
    draftKey,
    hydrated,
    prompt,
    selectPrompt,
    selectedPrompt: baseSelectedPrompt,
    selectedPromptKey,
    selectedPromptSlug,
    setPrompt,
  } = useMarketingToolPrompts({
    pageSlug: page.slug === "ai-age-filter" ? `${page.slug}:${locale}` : page.slug,
    persistDraft: !compact && !isInternalPromptTool,
    promptDraftMode: isLogoGenerator || isThumbnail || isFutureArt ? "brief" : "prompt",
    prompts,
    allowExtraPrompts: !compact && !recoveryTool,
    promptTextareaRef,
    runnerRef,
    startBlank: isBackgroundChanger || presentation === "model",
  });
  const hasFutureArtReference = isFutureArt && Boolean(referenceImage?.file);
  const selectedPrompt = useRunnerPreset(baseSelectedPrompt, {
    futureArtRatio: isFutureArt ? futureArtRatio : undefined,
    hasFutureArtReference,
    thumbnailRatio: isThumbnail ? thumbnailRatio : undefined,
    logoModel: isLogoGenerator ? logoModel : undefined,
  });
  const isSignedIn = Boolean(sessionData);
  const unresolvedPromptVariables = useMemo(
    () =>
      isBackgroundChanger || isLogoGenerator || isInternalPromptTool || isThumbnail || isFutureArt
        ? []
        : extractPromptVariables(prompt),
    [prompt, isBackgroundChanger, isLogoGenerator, isInternalPromptTool, isThumbnail, isFutureArt],
  );
  const primaryResult = getPrimaryImageResult(task);
  const notifyPrimaryResult = useEffectEvent((url: string) => onPrimaryResultReady?.(url));
  useEffect(() => {
    if (primaryResult?.url) notifyPrimaryResult(primaryResult.url);
  }, [primaryResult?.url]);
  const hasActiveTask = Boolean(signedOutTaskId || (task && ACTIVE_TASK_STATUSES.has(task.status)));
  referenceSelectionAllowed.current = !submittingRef.current && !hasActiveTask;
  const activeTaskId = task && !TERMINAL_TASK_STATUSES.has(task.status) ? task.id : signedOutTaskId;
  const needsReferenceImage = page.requiresReferenceImage;
  const draftReady =
    (!isThumbnail ||
      (prompt.trim().length <= 1000 && (!isBillingEnabled() || thumbnailMicroUsd !== null))) &&
    (isInternalPromptTool || prompt.trim().length > 0 || hasFutureArtReference) &&
    (!isBackgroundChanger || isBackgroundDirection(prompt)) &&
    (!isFutureArt || prompt.trim().length <= 6000) &&
    (!needsReferenceImage || Boolean(referenceImage?.file)) &&
    unresolvedPromptVariables.length === 0;
  const canSubmit =
    hydrated &&
    !recovery.unreadable &&
    (Boolean(recovery.pending) || draftReady) &&
    status !== "submitting" &&
    !loadingReference &&
    !hasActiveTask;
  let submitDisabledReason: string | null = null;
  if (unresolvedPromptVariables.length > 0) {
    submitDisabledReason = `${copy.fillVariablesToGenerate}: ${unresolvedPromptVariables.join(", ")}`;
  } else if (needsReferenceImage && !referenceImage?.file && !recovery.pending) {
    submitDisabledReason = copy.addReferenceToGenerate;
  }
  const resultAspectRatio = toCssAspectRatio(
    getTaskAspectRatio(task) ?? getPromptAspectRatio(selectedPrompt),
  );
  const modelHref = useMemo(() => {
    const modelRoute = getMarketingModelRoute(
      getTaskModelId(task) ?? selectedPrompt?.recommendedModel,
    );
    return modelRoute ? getLocalizedPath(modelRoute, locale) : null;
  }, [locale, selectedPrompt?.recommendedModel, task]);
  const launchPrompt = useMemo(
    () =>
      buildSelectedToolPrompt({
        isLogoGenerator,
        prompt,
        selectedPrompt,
      }),
    [isLogoGenerator, prompt, selectedPrompt],
  );
  const fullCanvasUrl = useMemo(
    () =>
      buildLaunchIntentUrl({
        toolSlug: page.slug,
        promptId: isInternalPromptTool ? undefined : selectedPrompt?.slug,
        prompt: isInternalPromptTool ? undefined : launchPrompt,
        modelId: selectedPrompt?.recommendedModel,
        requiresUpload: page.requiresReferenceImage,
        params: selectedPrompt?.suggestedParams,
      }),
    [isInternalPromptTool, launchPrompt, page.requiresReferenceImage, page.slug, selectedPrompt],
  );
  const { trackMarketingToolEvent, trackResultReady } = useMarketingToolAnalytics({
    isSignedIn,
    locale,
    selectedPrompt,
    toolSlug: page.slug,
  });
  const requestAuth = useCallback(
    (draftPrompt: string) => {
      trackMarketingToolEvent("marketing_tool_login_required", {
        promptEdited: isInternalPromptTool
          ? false
          : draftPrompt.trim() !== selectedPrompt?.prompt.trim(),
        source: "generate",
      });
      const attempt = crypto.randomUUID();
      pendingGenerateAttemptRef.current = attempt;
      writeStorage(pendingGenerateKey, attempt);
      authenticatedCloseRef.current = false;
      if (!isInternalPromptTool) writeStorage(draftKey, draftPrompt);
      writeStorage(selectedPromptKey, selectedPromptSlug);
      setAuthModalOpen(true);
      setError(null);
    },
    [
      draftKey,
      isInternalPromptTool,
      pendingGenerateKey,
      selectedPrompt,
      selectedPromptKey,
      selectedPromptSlug,
      trackMarketingToolEvent,
    ],
  );
  const submitGeneration = useCallback(async () => {
    if (!canSubmit || sessionPending || submittingRef.current) return;
    const trimmedPrompt = prompt.trim();
    if (!isSignedIn) {
      requestAuth(trimmedPrompt);
      return;
    }
    submittingRef.current = true;
    pendingGenerateAttemptRef.current = null;
    removeStorage(pendingGenerateKey);
    const promptEdited =
      isLogoGenerator || (!isInternalPromptTool && trimmedPrompt !== selectedPrompt?.prompt.trim());
    try {
      if (
        !(recoveryTool && recovery.pending) &&
        (await promptFirstPurchase(sessionData!.user.id, {
          toolSlug: page.slug,
          source: "tool_runner",
        }))
      )
        return;
      trackMarketingToolEvent("marketing_tool_generate_submit", {
        promptEdited,
        source: "tool_runner",
      });
      setStatus("submitting");
      setError(null);
      setTask(null);
      await ensureAppGenerationClearance();
      const input = {
        quoteRuntime,
        toolSlug: page.slug,
        ...(isThumbnail ? { thumbnail } : {}),
        prompt: isInternalPromptTool ? undefined : trimmedPrompt,
        promptSlug: selectedPromptSlug,
        model: ((selectedPrompt ?? availablePrompts[0])?.recommendedModel ??
          "gpt-image-2.6-flare") as AIModel,
        aspectRatio: getPromptAspectRatio(selectedPrompt ?? availablePrompts[0]) as AspectRatio,
      };
      let data: Awaited<ReturnType<typeof generateMarketingToolImage>>;
      if (recoveryTool) data = await recovery.submit(input, referenceImage?.file);
      else if (compact)
        data = await submitCompactImage(input, referenceImage?.file, compact.owner, lastTaskKey);
      else
        data = await generateMarketingToolImage({
          ...input,
          referenceImageUrl: referenceImage?.file
            ? await uploadMarketingToolImage(referenceImage.file)
            : undefined,
        });
      if (recoveryTool && getCurrentUserId() !== owner) return;
      if (!recoveryTool) writeStorage(lastTaskKey, data.task.id);
      setTask(data.task);
      if (data.task.status === "failed" || data.task.status === "cancelled") {
        setStatus("failed");
        setError(
          marketingTaskErrorMessage(data.task, {
            failed: copy.errors.generationFailed,
            contentPolicy: copy.errors.generationContentPolicy,
          }),
        );
      } else {
        setStatus(data.task.status === "succeeded" ? "succeeded" : "polling");
      }
      removeStorage(pendingGenerateKey);
      trackMarketingToolEvent("marketing_tool_generate_accepted", {
        promptEdited,
        resultCount: data.task.results?.length ?? 0,
        source: "tool_runner",
        taskStatus: data.task.status,
      });
      trackResultReady(data.task, "submit");
    } catch (err) {
      if (recoveryTool && getCurrentUserId() !== owner) return;
      if (err instanceof ApiError && err.code === "UNAUTHORIZED") {
        if (recoveryTool) setAuthModalOpen(true);
        else requestAuth(trimmedPrompt);
        setStatus("idle");
        return;
      }
      trackMarketingToolEvent("marketing_tool_generate_error", {
        errorCode: err instanceof ApiError ? err.code : null,
        promptEdited,
        source: "tool_runner",
      });
      setStatus("failed");
      if (err instanceof GenerationVerificationTimeoutError) {
        setError(copy.errors.verificationTimedOut);
      } else {
        setError(err instanceof Error ? err.message : copy.errors.startFailed);
      }
    } finally {
      submittingRef.current = false;
    }
  }, [
    quoteRuntime,
    canSubmit,
    compact,
    availablePrompts,
    recoveryTool,
    recovery,
    owner,
    copy.errors.generationFailed,
    copy.errors.generationContentPolicy,
    copy.errors.startFailed,
    copy.errors.verificationTimedOut,
    isInternalPromptTool,
    isLogoGenerator,
    isThumbnail,
    thumbnail,
    isSignedIn,
    lastTaskKey,
    page.slug,
    pendingGenerateKey,
    prompt,
    referenceImage?.file,
    requestAuth,
    selectedPrompt,
    selectedPromptSlug,
    sessionPending,
    sessionData?.user.id,
    setTask,
    trackMarketingToolEvent,
    trackResultReady,
  ]);
  const handleSubmit = useCallback(() => {
    if (!canSubmit || sessionPending || submittingRef.current) return;
    trackFirstCreationEvent("intent", { toolSlug: page.slug, source: "tool_runner" });
    void submitGeneration();
  }, [canSubmit, page.slug, sessionPending, submitGeneration]);
  const handleReferenceFileChange = async (file: File | null, preserveOnError = false) => {
    const attempt = ++referenceLoadAttempt.current;
    setLoadingReference(false);
    if (!canReplaceMarketingToolReference(submittingRef.current, hasActiveTask)) return false;
    if (!file) {
      if (isThumbnail) setThumbnail((current) => ({ ...current, mode: "create" }));
      setReferenceImage(null);
      setReferenceImageError(null);
      return true;
    }
    setLoadingReference(true);
    const result = await readReferenceImageFile(file);
    if (
      attempt !== referenceLoadAttempt.current ||
      !referenceMounted.current ||
      !referenceSelectionAllowed.current
    ) {
      if (!result.error) URL.revokeObjectURL(result.previewUrl);
      return false;
    }
    setLoadingReference(false);
    if (result.error) {
      if (!preserveOnError) setReferenceImage(null);
      setReferenceImageError(copy.errors[result.error]);
      return false;
    }
    if (isThumbnail) setThumbnail((current) => ({ ...current, mode: "create" }));
    setReferenceImage(result);
    setReferenceImageError(null);
    return true;
  };
  useEffect(() => {
    const shouldSubmit = consumePendingMarketingGeneration(pendingGenerateKey, {
      ready:
        hydrated &&
        !sessionPending &&
        isSignedIn &&
        (!authModalOpen || authenticatedCloseRef.current),
      canSubmit,
      expectedToken: pendingGenerateAttemptRef.current,
    });
    if (!shouldSubmit) return;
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
  useEffect(
    () => () => {
      if (referenceImage?.previewUrl) URL.revokeObjectURL(referenceImage.previewUrl);
    },
    [referenceImage?.previewUrl],
  );
  useRestoreMarketingTask({
    ready:
      hydrated &&
      !sessionPending &&
      isSignedIn &&
      !recovery.pending &&
      !task &&
      status !== "submitting",
    ownerKey: lastTaskKey,
    legacyKey: compact || recoveryTool ? undefined : legacyTaskKey,
    canRestore: () =>
      !submittingRef.current &&
      !(
        pendingGenerateAttemptRef.current &&
        readStorage(pendingGenerateKey) === pendingGenerateAttemptRef.current
      ),
    onRestore: (restoredTask) => {
      setTask(restoredTask);
      if (restoredTask.status === "succeeded") {
        setStatus("succeeded");
        trackMarketingToolEvent("marketing_tool_result_restore", {
          resultCount: restoredTask.results?.length ?? 0,
          source: "local_storage",
          taskStatus: restoredTask.status,
        });
        trackResultReady(restoredTask, "restore");
      } else if (restoredTask.status === "failed" || restoredTask.status === "cancelled") {
        setStatus("failed");
        setError(
          marketingTaskErrorMessage(restoredTask, {
            failed: copy.errors.generationFailed,
            contentPolicy: copy.errors.generationContentPolicy,
          }),
        );
      } else setStatus("polling");
    },
  });
  const polling = useMarketingTaskPolling({
    taskId: activeTaskId,
    signedIn: isSignedIn,
    onUnauthorized: () => void refetch(),
    onError: (err) => setError(err instanceof Error ? err.message : copy.errors.refreshFailed),
    onTask: (nextTask) => {
      setError(null);
      updateTask(nextTask);
      trackResultReady(nextTask, "poll");
      if (nextTask.status === "succeeded") setStatus("succeeded");
      else if (nextTask.status === "failed" || nextTask.status === "cancelled") {
        setStatus("failed");
        setError(
          marketingTaskErrorMessage(nextTask, {
            failed: copy.errors.generationFailed,
            contentPolicy: copy.errors.generationContentPolicy,
          }),
        );
      } else setStatus("polling");
    },
  });

  const retryStatus = isSignedIn ? polling.resume : () => setAuthModalOpen(true);

  const handlePromptSelectChange = (slug: string) => {
    const nextPrompt = selectPrompt(slug);
    if (!nextPrompt) return;

    trackMarketingToolEvent(
      "marketing_tool_prompt_select",
      { source: "preset_select" },
      nextPrompt,
    );
  };

  const loadReferenceExample = async (
    example: { src: string; promptSlug: string },
    adaptCover = false,
  ) => {
    if (!referenceSelectionAllowed.current) return;
    const attempt = ++referenceLoadAttempt.current;
    setLoadingReference(true);
    if (!adaptCover) setReferenceImage(null);
    setReferenceImageError(null);
    try {
      const response = await fetch(example.src);
      if (!response.ok) throw new Error(copy.errors.referenceReadFailed);
      const blob = await response.blob();
      if (attempt !== referenceLoadAttempt.current || !referenceSelectionAllowed.current) return;
      if (
        !(await handleReferenceFileChange(
          new File([blob], "reference.webp", { type: blob.type }),
          adaptCover,
        ))
      )
        return;
      handlePromptSelectChange(example.promptSlug);
      if (adaptCover) {
        // ponytail: reuse confirmed upload ownership; direct result references can avoid a copy later.
        setThumbnail((current) => ({ ...current, mode: "adapt" }));
        if (!prompt.trim()) setPrompt(page.description);
      }
    } catch {
      if (attempt === referenceLoadAttempt.current)
        setReferenceImageError(copy.errors.referenceReadFailed);
    } finally {
      if (attempt === referenceLoadAttempt.current) setLoadingReference(false);
    }
  };

  const hasReferenceExamples = Boolean(referenceExamples?.length);
  const selectExampleFromHash = useEffectEvent(() => {
    const slug = readPromptSlugFromHash();
    if (!referenceSelectionAllowed.current || !availablePrompts.some((item) => item.slug === slug))
      return;
    const example = referenceExamples?.find((item) => item.promptSlug === slug);
    if (example) void loadReferenceExample(example);
    else handleReferenceFileChange(null);
  });
  useEffect(() => {
    if (!hasReferenceExamples || !hydrated) return;
    const syncReference = () => selectExampleFromHash();
    syncReference();
    window.addEventListener("hashchange", syncReference);
    return () => window.removeEventListener("hashchange", syncReference);
  }, [hasReferenceExamples, hydrated]);

  const handleContinue = async () => {
    if (!task || !primaryResult) return;
    trackMarketingToolEvent("marketing_tool_continue_canvas_click", {
      resultCount: task.results?.length ?? 0,
      source: "result_panel",
      taskStatus: task.status,
    });
    setIsContinuing(true);
    setError(null);

    try {
      const data = await continueMarketingToolTask(task.id, primaryResult.mediaId);
      trackMarketingToolEvent("marketing_tool_continue_canvas", {
        resultCount: task.results?.length ?? 0,
        source: "result_panel",
        taskStatus: task.status,
      });
      window.location.href = data.canvasUrl;
    } catch (err) {
      if (err instanceof ApiError && err.code === "UNAUTHORIZED") setAuthModalOpen(true);
      else {
        trackMarketingToolEvent("marketing_tool_continue_canvas_error", {
          errorCode: err instanceof ApiError ? err.code : null,
          source: "result_panel",
          taskStatus: task.status,
        });
        setError(err instanceof Error ? err.message : copy.errors.openCanvasFailed);
      }
      setIsContinuing(false);
    }
  };

  const handleAuthenticated = useCallback(async () => {
    const attempt = pendingGenerateAttemptRef.current;
    await refetch?.();
    if (pendingGenerateAttemptRef.current !== attempt) return;
    authenticatedCloseRef.current = true;
    trackMarketingToolEvent("marketing_tool_authenticated", { source: "auth_modal" });
  }, [refetch, trackMarketingToolEvent]);

  const handleAuthOpenChange = useCallback(
    (open: boolean) => {
      if (!open && !authenticatedCloseRef.current) {
        pendingGenerateAttemptRef.current = null;
        removeStorage(pendingGenerateKey);
      }
      setAuthModalOpen(open);
    },
    [pendingGenerateKey],
  );

  if (compact)
    return (
      <CompactTool
        compact={compact}
        sourceKey={lastTaskKey}
        slug={page.slug}
        locale={locale}
        task={task}
        reference={referenceImage}
        referenceError={referenceImageError}
        error={error}
        busy={status === "submitting" || hasActiveTask}
        canSubmit={canSubmit && !sessionPending}
        onFile={handleReferenceFileChange}
        onSubmit={handleSubmit}
      >
        {isBackgroundChanger && <BackgroundDirection value={prompt} onChange={setPrompt} />}
        {polling.paused && (
          <button type="button" onClick={retryStatus}>
            {accountCopy[locale].retry}
          </button>
        )}
      </CompactTool>
    );
  return (
    <>
      {presentation !== "model" && !recovery.pending && referenceExamples?.length ? (
        <div className="mx-auto mb-4 flex max-w-4xl flex-wrap justify-center gap-2">
          {referenceExamples.map((example) => (
            <button
              key={example.promptSlug}
              type="button"
              disabled={loadingReference || status === "submitting" || hasActiveTask}
              className="rounded-full border border-border bg-background px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
              onClick={() => void loadReferenceExample(example)}
            >
              {example.label}
            </button>
          ))}
        </div>
      ) : null}
      <MarketingToolComposer
        onRetryStatus={polling.paused ? retryStatus : undefined}
        thumbnailControls={
          isThumbnail ? (
            <ThumbnailControls
              locale={locale}
              options={thumbnail}
              ratio={thumbnailRatio}
              brief={prompt}
              disabled={loadingReference || status === "submitting" || hasActiveTask}
              onOptions={setThumbnail}
              onRatio={setThumbnailRatio}
              onBrief={setPrompt}
              onReset={() => handleReferenceFileChange(null)}
            />
          ) : undefined
        }
        thumbnailCost={
          isThumbnail && isBillingEnabled() ? (
            <div className="max-w-xl text-sm">
              <p className="font-medium">
                {thumbnailMicroUsd === null
                  ? thumbnailCopy[locale].costUnavailable
                  : `${thumbnailCopy[locale].cost} ${formatQuoteUsd(thumbnailMicroUsd)}`}
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {thumbnailCopy[locale].paymentNote}
              </p>
              <a
                className="mt-2 inline-block text-xs underline underline-offset-4"
                href={`${getLocalizedPath("/pricing", locale)}`}
              >
                {accountCopy[locale].addBalance}
              </a>
            </div>
          ) : undefined
        }
        thumbnailResultAction={
          isThumbnail && primaryResult && task?.status === "succeeded" ? (
            <button
              type="button"
              disabled={loadingReference || hasActiveTask || status === "submitting"}
              className="mt-4 rounded-full border border-border px-5 py-3 text-sm font-semibold disabled:opacity-50"
              onClick={() =>
                void loadReferenceExample(
                  { src: primaryResult.url, promptSlug: selectedPromptSlug },
                  true,
                )
              }
            >
              {thumbnailCopy[locale].adapt}
            </button>
          ) : undefined
        }
        availablePrompts={availablePrompts}
        pendingSubmission={recovery.pending?.body}
        unreadableSubmission={recovery.unreadable}
        onNewDraft={() => {
          if (submittingRef.current || !recovery.discard()) return;
          setPrompt("");
          void handleReferenceFileChange(null);
          setError(null);
        }}
        canSubmit={canSubmit}
        copy={copy}
        error={error}
        fullCanvasUrl={fullCanvasUrl}
        hasActiveTask={hasActiveTask}
        hydrated={hydrated}
        isContinuing={isContinuing}
        isLogoGenerator={isLogoGenerator}
        isAutomaticWatermarkTool={isAutomaticWatermarkTool}
        isSignedIn={isSignedIn}
        locale={locale}
        modelHref={isThumbnail ? null : modelHref}
        needsReferenceImage={needsReferenceImage || Boolean(referenceExamples?.length)}
        onContinue={handleContinue}
        onOpenCanvas={() =>
          trackMarketingToolEvent("marketing_tool_open_canvas", { source: "secondary_cta" })
        }
        onFutureArtRatioChange={setFutureArtRatio}
        onModelChange={isLogoGenerator ? setLogoModel : undefined}
        onPromptChange={setPrompt}
        onPromptSelectChange={handlePromptSelectChange}
        onReferenceFileChange={handleReferenceFileChange}
        onSubmit={handleSubmit}
        page={page}
        presentation={presentation}
        primaryResult={primaryResult}
        prompt={prompt}
        promptTextareaRef={promptTextareaRef}
        referenceImage={referenceImage}
        referenceImageError={referenceImageError}
        resultAspectRatio={resultAspectRatio}
        runnerRef={runnerRef}
        selectedPrompt={selectedPrompt}
        selectedPromptSlug={selectedPromptSlug}
        sessionPending={sessionPending}
        showHeader={showHeader}
        status={status}
        submitDisabledReason={submitDisabledReason}
        task={task}
        titleLevel={titleLevel}
        unresolvedPromptVariables={unresolvedPromptVariables}
      />
      <MarketingToolHistory
        isSignedIn={isSignedIn}
        locale={locale}
        selectedTaskId={task?.id}
        selectedTaskStatus={task?.status}
        toolSlug={page.slug}
      />
      <MarketingAuthModal
        copy={copy.auth}
        onAuthenticated={handleAuthenticated}
        onOpenChange={handleAuthOpenChange}
        open={authModalOpen && !isSignedIn}
      />
    </>
  );
}
