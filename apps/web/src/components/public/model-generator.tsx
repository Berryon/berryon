import { Sparkle, SpinnerGap } from "@phosphor-icons/react";
import type { AIModel, AspectRatio } from "@repo/shared";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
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
  modelId?: AIModel;
  page: MarketingModelPage;
  presentation?: "default" | "pilot";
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
  modelId,
  page,
  presentation = "default",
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
  const lastTaskKey = useMemo(() => storageKey(page.slug, "last-task-id"), [page.slug]);
  const pendingGenerateKey = useMemo(() => storageKey(page.slug, "pending-generate"), [page.slug]);
  const {
    availablePrompts,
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
  });
  const [aspectRatio, setAspectRatio] = useState(
    getSupportedAspectRatio(getPromptAspectRatio(selectedPrompt), supportedAspectRatios),
  );

  useEffect(() => {
    setAspectRatio(
      getSupportedAspectRatio(getPromptAspectRatio(selectedPrompt), supportedAspectRatios),
    );
  }, [selectedPrompt, supportedAspectRatios]);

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
  const canSubmit =
    Boolean(prompt.trim()) &&
    unresolvedVariables.length === 0 &&
    !active &&
    status !== "submitting";
  const model = (modelId ?? page.modelId) as AIModel;
  const credits = estimateMarketingToolImageCredits(model, aspectRatio as AspectRatio);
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
    trackMarketingToolEvent("marketing_tool_generate_submit", {
      promptEdited: trimmedPrompt !== selectedPrompt?.prompt.trim(),
      source: "model_generator",
    });
    setStatus("submitting");
    setError(null);
    setTask(null);
    const generationRun = generationRunRef.current;
    const generation = preparePrompt
      ? preparePrompt(trimmedPrompt)
      : { prompt: trimmedPrompt, promptSlug: selectedPrompt?.slug ?? "" };
    try {
      const data = await generateImage({
        aspectRatio: aspectRatio as AspectRatio,
        model,
        prompt: generation.prompt,
        promptSlug: generation.promptSlug,
        toolSlug: page.slug,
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
    isSignedIn,
    lastTaskKey,
    model,
    page.slug,
    pendingGenerateKey,
    prompt,
    requestAuth,
    sessionPending,
    runnerCopy.errors.generationFailed,
    runnerCopy.errors.startFailed,
    selectedPrompt?.prompt,
    selectedPrompt?.slug,
    preparePrompt,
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

  if (!selectedPrompt || !aspectRatio) return null;

  const compactTryout = hidePromptExamples;
  const aspectAndCredits = (
    <div
      className={
        compactTryout ? "flex min-w-0 flex-wrap items-center gap-2" : "flex flex-wrap gap-3 text-sm"
      }
    >
      <label className={compactTryout ? "inline-flex items-center gap-1.5" : "grid min-w-44 gap-1"}>
        <span className="text-muted-foreground text-xs">{copy.aspectRatio}</span>
        <select
          className={
            compactTryout
              ? "h-8 rounded-full border border-input bg-background px-2 text-xs"
              : "h-10 rounded-full border border-input bg-background px-3"
          }
          onChange={(event) => setAspectRatio(event.currentTarget.value)}
          value={aspectRatio}
        >
          {supportedAspectRatios.map((ratio) => (
            <option key={ratio} value={ratio}>
              {ratio}
            </option>
          ))}
        </select>
      </label>
      <div
        className={
          compactTryout
            ? "inline-flex items-center gap-1.5 rounded-full bg-muted/45 px-2 py-1 text-xs"
            : "grid min-w-44 gap-1 rounded-xl bg-muted/45 px-3 py-2"
        }
      >
        <span className="text-muted-foreground text-xs">{copy.credits}</span>
        <span className="font-medium">{credits ?? "-"}</span>
      </div>
    </div>
  );

  return (
    <section
      className={
        isPilotPresentation
          ? "mx-auto w-full max-w-5xl scroll-mt-8 px-4 py-6 md:px-6 md:py-8"
          : "mx-auto w-full max-w-352 scroll-mt-8 px-4 py-16 md:px-6"
      }
      data-hydrated={hydrated ? "true" : "false"}
      data-testid="model-generator"
      id="model-generator"
      ref={runnerRef}
    >
      <div
        className={
          compactTryout ? "border-border/75 border-y py-4" : "border-border/75 border-y py-6"
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-border/75 border-b pb-4">
          <div>
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {copy.console}
            </p>
            {isPilotPresentation ? null : (
              <h2 className="mt-2 font-serif text-4xl leading-none">{page.title}</h2>
            )}
          </div>
          <button
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-60"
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

        <div
          className={
            compactTryout
              ? "grid gap-4 py-4 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start"
              : "grid gap-4 py-6"
          }
        >
          <div className={compactTryout ? "grid gap-3" : "grid gap-4"}>
            {compactTryout ? null : controls}
            <label className="font-medium text-sm" htmlFor={`${page.slug}-prompt`}>
              {promptLabel ?? copy.prompt}
            </label>
            {promptHint ? (
              <p className="text-muted-foreground text-xs leading-5">{promptHint}</p>
            ) : null}
            <div
              className={
                compactTryout
                  ? "overflow-hidden rounded-xl border border-input bg-background/70"
                  : "contents"
              }
            >
              <textarea
                className={
                  compactTryout
                    ? "min-h-32 w-full resize-y border-0 bg-transparent p-3 text-sm leading-6 outline-none md:text-sm"
                    : "min-h-72 w-full resize-y rounded-xl border border-input bg-background/70 p-5 text-sm leading-7 md:text-base"
                }
                id={`${page.slug}-prompt`}
                onChange={(event) => setPrompt(event.currentTarget.value)}
                ref={promptTextareaRef}
                value={prompt}
              />
              {compactTryout ? (
                <div className="flex flex-wrap items-center gap-2 border-input border-t px-2 py-1.5">
                  {controls}
                  {aspectAndCredits}
                </div>
              ) : null}
            </div>
            {compactTryout ? null : aspectAndCredits}
            {unresolvedVariables.length > 0 ? (
              <p className="text-muted-foreground text-xs leading-5">
                {runnerCopy.fillVariablesToGenerate}: {unresolvedVariables.join(", ")}
              </p>
            ) : null}
          </div>

          {compactTryout ? (
            <MarketingToolResultPanel
              compact
              copy={runnerCopy}
              error={error}
              hasActiveTask={active}
              isContinuing={isContinuing}
              modelHref={getLocalizedPath(page.route, locale)}
              onContinue={() => void handleContinue()}
              pageTitle={page.title}
              primaryResult={primaryResult}
              resultAspectRatio={toCssAspectRatio(getTaskAspectRatio(task) ?? aspectRatio)}
              status={status}
              task={task}
            />
          ) : null}
        </div>

        {compactTryout ? null : (
          <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="grid content-start gap-3 border-border/75 border-t pt-5 lg:border-t-0 lg:pt-0">
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.16em]">
                {copy.examples}
              </p>
              <div className="grid border-border/75 border-t">
                {availablePrompts.map((item) => (
                  <button
                    className={
                      item.slug === selectedPromptSlug
                        ? "border-border/75 border-b bg-primary px-3 py-3 text-left text-primary-foreground"
                        : "border-border/75 border-b px-3 py-3 text-left transition hover:bg-card/35"
                    }
                    key={item.slug}
                    onClick={() => handlePromptSelect(item.slug)}
                    type="button"
                  >
                    <span className="block font-medium text-sm leading-6">{item.title}</span>
                    <span className="mt-1 line-clamp-2 block text-xs leading-5 opacity-75">
                      {item.description}
                    </span>
                  </button>
                ))}
              </div>
              <MarketingToolPromptVariables
                copy={runnerCopy.promptVariables}
                key={selectedPrompt.slug}
                onPromptChange={setPrompt}
                pageSlug={page.slug}
                prompt={selectedPrompt}
              />
            </div>

            <MarketingToolResultPanel
              copy={runnerCopy}
              error={error}
              hasActiveTask={active}
              isContinuing={isContinuing}
              modelHref={getLocalizedPath(page.route, locale)}
              onContinue={() => void handleContinue()}
              pageTitle={page.title}
              primaryResult={primaryResult}
              resultAspectRatio={toCssAspectRatio(getTaskAspectRatio(task) ?? aspectRatio)}
              status={status}
              task={task}
            />
          </div>
        )}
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
