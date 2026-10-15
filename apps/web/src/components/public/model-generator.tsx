import { Sparkle, SpinnerGap } from "@phosphor-icons/react";
import {
  type AIModel,
  type AspectRatio,
  IMAGE_MODEL_REGISTRY,
  type ImageQuality,
  type ImageSize,
} from "@repo/shared";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { promptFirstPurchase } from "@/lib/first-purchase";
import {
  continueMarketingToolTask,
  estimateMarketingToolImageCredits,
  generateMarketingToolImage,
  getMarketingToolTask,
  type MarketingToolTask,
} from "@/lib/marketing-tool-client";
import { pollTask } from "@/lib/poll-task";
import { MarketingAuthModal } from "../../../marketing/components/marketing/MarketingAuthModal";
import { MarketingToolPromptVariables } from "../../../marketing/components/marketing/MarketingToolPromptVariables";
import { MarketingToolResultPanel } from "../../../marketing/components/marketing/MarketingToolResultPanel";
import { modelGeneratorCopy } from "../../../marketing/components/marketing/marketing-model-generator-copy";
import { useMarketingToolAnalytics } from "../../../marketing/components/marketing/useMarketingToolAnalytics";
import { useMarketingToolPrompts } from "../../../marketing/components/marketing/useMarketingToolPrompts";
import { componentCopy } from "../../../marketing/data/locales/components";
import type { MarketingModelPage, MarketingPrompt } from "../../../marketing/data/schemas";
import { getLocalizedPath, type MarketingLocale } from "../../../marketing/lib/i18n";
import {
  consumePendingMarketingGeneration,
  getPrimaryImageResult,
  getTaskAspectRatio,
  readStorage,
  removeStorage,
  storageKey,
  toCssAspectRatio,
  writeStorage,
} from "../../../marketing/lib/marketing-tools-api";
import { extractPromptVariables } from "../../../marketing/lib/prompt-quality";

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
  const activeAspectRatios = activeConfig.supportedAspectRatios ?? supportedAspectRatios;
  const [imageSize, setImageSize] = useState<ImageSize>(
    activeConfig.supportedSizes.includes("1K") ? "1K" : activeConfig.supportedSizes[0],
  );
  const [quality, setQuality] = useState<ImageQuality>("medium");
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
    };
  }, [pendingGenerateKey]);

  const isSignedIn = Boolean(session);
  const unresolvedVariables = useMemo(() => extractPromptVariables(prompt), [prompt]);
  const primaryResult = getPrimaryImageResult(task);
  const active = task?.status === "queued" || task?.status === "running";
  const promptMaxLength = model === "nano-banana-2.1" ? 4000 : undefined;
  const promptMinLength = model === "nano-banana-2.1" ? 3 : 1;
  const canSubmit =
    prompt.trim().length >= promptMinLength &&
    (!promptMaxLength || prompt.trim().length <= promptMaxLength) &&
    unresolvedVariables.length === 0 &&
    !active &&
    status !== "submitting";
  const credits = estimateMarketingToolImageCredits(
    model,
    aspectRatio as AspectRatio,
    imageSize,
    quality,
    0,
  );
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
      const data = await generateImage({
        aspectRatio: aspectRatio as AspectRatio,
        imageSize,
        model,
        prompt: generation.prompt,
        promptSlug: generation.promptSlug,
        quality,
        toolSlug: modelIds?.length ? "model-generator" : page.slug,
      });
      if (!mountedRef.current || generationRun !== generationRunRef.current) return;
      writeStorage(lastTaskKey, data.task.id);
      setTask(data.task);
      if (data.task.status === "succeeded") setStatus("succeeded");
      else if (data.task.status === "failed" || data.task.status === "cancelled") {
        setStatus("failed");
        setError(data.task.errorMessage || runnerCopy.errors.generationFailed);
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
    imageSize,
    isSignedIn,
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
          setError(restoredTask.errorMessage || runnerCopy.errors.generationFailed);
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
          setError(nextTask.errorMessage || runnerCopy.errors.generationFailed);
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

  if (!aspectRatio) return null;
  const configuredSelectedPrompt =
    selectedPrompt && prompts.some((item) => item.slug === selectedPrompt.slug)
      ? selectedPrompt
      : undefined;

  const aspectAndCredits = (
    <div className="grid grid-cols-2 gap-3 text-sm">
      <label className="grid min-w-0 gap-1.5">
        <span className="text-muted-foreground text-xs">{copy.aspectRatio}</span>
        <select
          className="h-10 min-w-0 rounded-xl border border-input bg-background px-3"
          onChange={(event) => setAspectRatio(event.currentTarget.value)}
          value={aspectRatio}
        >
          {activeAspectRatios.map((ratio) => (
            <option key={ratio} value={ratio}>
              {ratio}
            </option>
          ))}
        </select>
      </label>
      {activeConfig.supportedSizes.length > 1 ? (
        <label className="grid min-w-0 gap-1.5">
          <span className="text-muted-foreground text-xs">{copy.resolution}</span>
          <select
            className="h-10 min-w-0 rounded-xl border border-input bg-background px-3"
            onChange={(event) => setImageSize(event.currentTarget.value as ImageSize)}
            value={imageSize}
          >
            {activeConfig.supportedSizes.map((size) => (
              <option key={size}>{size}</option>
            ))}
          </select>
        </label>
      ) : null}
      {activeConfig.supportsQuality ? (
        <label className="grid min-w-0 gap-1.5">
          <span className="text-muted-foreground text-xs">{copy.quality}</span>
          <select
            className="h-10 min-w-0 rounded-xl border border-input bg-background px-3"
            onChange={(event) => setQuality(event.currentTarget.value as ImageQuality)}
            value={quality}
          >
            {(["low", "medium", "high"] as const).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="grid min-w-0 gap-1.5 rounded-xl bg-muted/55 px-3 py-2">
        <span className="text-muted-foreground text-xs">{copy.credits}</span>
        <strong>{credits ?? "-"}</strong>
      </div>
    </div>
  );

  return (
    <section
      className={
        isPilotPresentation
          ? "mx-auto w-full max-w-7xl scroll-mt-8 px-4 py-6 md:px-6 md:py-8"
          : "mx-auto w-full max-w-7xl scroll-mt-8 px-4 py-16 md:px-6"
      }
      data-hydrated={hydrated ? "true" : "false"}
      data-testid="model-generator"
      id="model-generator"
      ref={runnerRef}
    >
      <div className="public-tool-workbench overflow-hidden rounded-[1.75rem] border border-border/75 bg-card/45 p-4 shadow-[0_28px_110px_rgba(0,0,0,0.12)]">
        <div className="public-tool-grid">
          <div className="flex min-w-0 flex-col rounded-[1.35rem] bg-background/70 p-5">
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {copy.console}
            </p>
            <h2 className="mt-2 font-serif text-3xl leading-tight">{page.title}</h2>
            {availableModels.length > 1 ? (
              <label className="mt-5 grid gap-2 text-sm" htmlFor={`${page.slug}-model`}>
                {copy.model}
                <select
                  className="h-10 rounded-xl border border-input bg-background px-3"
                  disabled={active || status === "submitting"}
                  id={`${page.slug}-model`}
                  onChange={(event) => {
                    const nextModel = event.currentTarget.value as AIModel;
                    applyModelSelection(nextModel, selectedPrompt);
                  }}
                  value={model}
                >
                  {availableModels.map((modelId) => (
                    <option key={modelId} value={modelId}>
                      {IMAGE_MODEL_REGISTRY[modelId].name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {controls ? <div className="mt-5">{controls}</div> : null}
            <label className="mt-5 font-medium text-sm" htmlFor={`${page.slug}-prompt`}>
              {promptLabel ?? copy.prompt}
            </label>
            {promptHint ? (
              <p className="mt-1.5 text-muted-foreground text-xs leading-5">{promptHint}</p>
            ) : null}
            <textarea
              className="public-tool-textarea mt-2 w-full rounded-xl border border-input bg-background p-4 text-sm leading-6"
              id={`${page.slug}-prompt`}
              maxLength={promptMaxLength}
              minLength={promptMinLength}
              onChange={(event) => setPrompt(event.currentTarget.value)}
              ref={promptTextareaRef}
              value={prompt}
            />
            {!hidePromptExamples && prompts.length > 1 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {prompts.map((item) => (
                  <button
                    className={
                      item.slug === selectedPromptSlug
                        ? "rounded-full bg-primary px-3 py-1.5 text-left text-primary-foreground text-xs"
                        : "rounded-full border border-border px-3 py-1.5 text-left text-xs hover:bg-muted"
                    }
                    key={item.slug}
                    onClick={() => handlePromptSelect(item.slug)}
                    type="button"
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            ) : null}
            {!hidePromptExamples && selectedPrompt ? (
              <div className="mt-3">
                <MarketingToolPromptVariables
                  copy={runnerCopy.promptVariables}
                  key={selectedPrompt?.slug}
                  onPromptChange={setPrompt}
                  pageSlug={page.slug}
                  prompt={selectedPrompt}
                />
              </div>
            ) : null}
            {unresolvedVariables.length > 0 ? (
              <p className="mt-3 text-muted-foreground text-xs leading-5">
                {runnerCopy.fillVariablesToGenerate}: {unresolvedVariables.join(", ")}
              </p>
            ) : null}
            <div className="mt-5">{aspectAndCredits}</div>
            <button
              className="mt-5 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-60"
              data-testid="model-generator-submit"
              disabled={!canSubmit || sessionPending}
              onClick={() => void submitGeneration()}
              type="button"
            >
              {active || status === "submitting" ? (
                <SpinnerGap className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkle className="h-4 w-4" />
              )}
              {isSignedIn ? copy.generate : copy.signIn}
            </button>
          </div>

          <div className="min-w-0">
            <MarketingToolResultPanel
              copy={runnerCopy}
              emptyPreview={
                hidePromptExamples
                  ? preview
                  : configuredSelectedPrompt
                    ? {
                        alt: configuredSelectedPrompt.title,
                        src: configuredSelectedPrompt.thumbnail,
                      }
                    : undefined
              }
              error={error}
              hasActiveTask={active}
              isContinuing={isContinuing}
              modelHref={getLocalizedPath(page.route, locale)}
              onContinue={() => void handleContinue()}
              pageTitle={page.title}
              presentation="workspace"
              primaryResult={primaryResult}
              resultAspectRatio={toCssAspectRatio(getTaskAspectRatio(task) ?? aspectRatio)}
              status={status}
              task={task}
            />
          </div>
        </div>
      </div>
      <MarketingAuthModal
        copy={componentCopy[locale].marketingToolRunner.auth}
        onAuthenticated={handleAuthenticated}
        onOpenChange={handleAuthOpenChange}
        open={authModalOpen && !isSignedIn}
      />
    </section>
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
