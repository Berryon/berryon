import { ImageSquareIcon, SparkleIcon } from "@phosphor-icons/react";
import type { UpscaleFactor } from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { type CompactPresentation, CompactTool } from "@/components/home-tools/compact-tool";
import { UpscaleSettings } from "@/components/home-tools/tool-options";
import { ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { promptFirstPurchase } from "@/lib/first-purchase";
import {
  continueMarketingToolTask,
  getMarketingToolTask,
  runMarketingToolOperation,
  uploadMarketingToolSource,
} from "@/lib/marketing-tool-client";
import { pollTask } from "@/lib/poll-task";
import { useQuoteRuntime } from "@/lib/pricing-tariffs-client";
import type { MarketingToolPage } from "../../data";
import { componentCopy } from "../../data/locales/components";
import { getToolPageExampleSection } from "../../data/tool-page-examples";
import { DEFAULT_LOCALE, getLocalizedPath, type MarketingLocale } from "../../lib/i18n";
import { buildLaunchIntentUrl } from "../../lib/launch-intent";
import { marketingTaskErrorMessage } from "../../lib/marketing-task-error";
import {
  ACTIVE_TASK_STATUSES,
  canReplaceMarketingToolReference,
  consumePendingMarketingGeneration,
  getPrimaryImageResult,
  getTaskAspectRatio,
  getTaskModelId,
  type MarketingToolTaskSummary,
  readStorage,
  removeStorage,
  storageKey,
  TERMINAL_TASK_STATUSES,
  toCssAspectRatio,
  writeStorage,
} from "../../lib/marketing-tools-api";
import { fixedImageOperationComposerCopy } from "./fixed-image-operation-composer-copy";
import { MarketingAuthModal } from "./MarketingAuthModal";
import { MarketingToolHistory } from "./MarketingToolHistory";
import { MarketingToolReferenceUpload } from "./MarketingToolReferenceUpload";
import { MarketingToolResultPanel } from "./MarketingToolResultPanel";
import { getMarketingModelRoute } from "./marketing-model-routing";
import { type ReferenceImageState, readReferenceImageFile } from "./marketing-tool-reference-image";
import { useMarketingToolAnalytics } from "./useMarketingToolAnalytics";
import { useRestoreMarketingTask } from "./useRestoreMarketingTask";

type Props = {
  compact?: CompactPresentation;
  locale?: MarketingLocale;
  page: Pick<MarketingToolPage, "slug" | "title" | "description" | "primaryKeyword">;
  titleLevel?: "h1" | "h2";
};

type ToolStatus = "idle" | "submitting" | "polling" | "succeeded" | "failed";

const FIXED_OPERATION_SLUGS = new Set(["ai-background-remover", "ai-image-upscaler"]);

function isFixedOperationSlug(slug: string): slug is "ai-background-remover" | "ai-image-upscaler" {
  return FIXED_OPERATION_SLUGS.has(slug);
}

export function FixedImageOperationTool({
  compact,
  locale = DEFAULT_LOCALE,
  page,
  titleLevel = "h1",
}: Props) {
  const [upscaleFactor, setUpscaleFactor] = useState<UpscaleFactor>("x2");
  const copy = componentCopy[locale].marketingToolRunner;
  const quoteRuntime = useQuoteRuntime();
  const [task, setTask] = useState<MarketingToolTaskSummary | null>(null);
  const [status, setStatus] = useState<ToolStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isContinuing, setIsContinuing] = useState(false);
  const [referenceImage, setReferenceImage] = useState<ReferenceImageState | null>(null);
  const [referenceImageError, setReferenceImageError] = useState<string | null>(null);
  const { data: sessionData, isPending: sessionPending, refetch } = useSession();
  const submittingRef = useRef(false);
  const mountedRef = useRef(false);
  const generationAttemptRef = useRef(0);
  const referenceLoadAttempt = useRef(0);
  const pendingGenerateAttemptRef = useRef<string | null>(null);
  const authenticatedCloseRef = useRef(false);
  const runnerRef = useRef<HTMLElement | null>(null);
  const lastTaskKey = storageKey(
    page.slug,
    compact ? `last-task-id:${compact.owner}` : "last-task-id",
  );
  const pendingGenerateKey = useMemo(() => storageKey(page.slug, "pending-generate"), [page.slug]);
  const isSignedIn = Boolean(sessionData);
  const primaryResult = getPrimaryImageResult(task);
  const hasActiveTask = task ? ACTIVE_TASK_STATUSES.has(task.status) : false;
  const activeTaskId = task && !TERMINAL_TASK_STATUSES.has(task.status) ? task.id : null;
  const canSubmit =
    isFixedOperationSlug(page.slug) &&
    Boolean(referenceImage?.file) &&
    status !== "submitting" &&
    !hasActiveTask;
  const submitDisabledReason = !referenceImage?.file ? copy.addReferenceToGenerate : null;
  const example = getToolPageExampleSection(page.slug, locale)?.examples[0];
  const composerCopy = isFixedOperationSlug(page.slug)
    ? fixedImageOperationComposerCopy[locale][page.slug]
    : fixedImageOperationComposerCopy[locale]["ai-background-remover"];
  const resultAspectRatio = toCssAspectRatio(getTaskAspectRatio(task) ?? "1:1");
  const modelHref = useMemo(() => {
    const modelRoute = getMarketingModelRoute(getTaskModelId(task));
    return modelRoute ? getLocalizedPath(modelRoute, locale) : null;
  }, [locale, task]);
  const fullCanvasUrl = useMemo(
    () => buildLaunchIntentUrl({ requiresUpload: true, toolSlug: page.slug }),
    [page.slug],
  );
  const { trackMarketingToolEvent, trackResultReady } = useMarketingToolAnalytics({
    isSignedIn,
    locale,
    selectedPrompt: undefined,
    toolSlug: page.slug,
  });

  const requestAuth = useCallback(() => {
    trackMarketingToolEvent("marketing_tool_login_required", { source: "fixed_operation" });
    const attempt = crypto.randomUUID();
    pendingGenerateAttemptRef.current = attempt;
    writeStorage(pendingGenerateKey, attempt);
    authenticatedCloseRef.current = false;
    setAuthModalOpen(true);
    setError(null);
  }, [pendingGenerateKey, trackMarketingToolEvent]);

  const submitOperation = useCallback(async () => {
    if (
      !isFixedOperationSlug(page.slug) ||
      !referenceImage?.file ||
      !canSubmit ||
      sessionPending ||
      submittingRef.current
    ) {
      return;
    }
    if (!isSignedIn) {
      requestAuth();
      return;
    }

    const attempt = generationAttemptRef.current + 1;
    generationAttemptRef.current = attempt;
    const isCurrentAttempt = () => mountedRef.current && generationAttemptRef.current === attempt;
    submittingRef.current = true;
    pendingGenerateAttemptRef.current = null;
    removeStorage(pendingGenerateKey);
    try {
      if (await promptFirstPurchase(sessionData!.user.id)) return;
      if (!isCurrentAttempt()) return;
      trackMarketingToolEvent("marketing_tool_generate_submit", { source: "fixed_operation" });
      setStatus("submitting");
      setError(null);
      setTask(null);
      const {
        cdnUrl: imageUrl,
        width,
        height,
      } = await uploadMarketingToolSource(referenceImage.file, compact?.owner);
      if (!isCurrentAttempt()) return;
      const data = await runMarketingToolOperation({
        quoteRuntime,
        imageUrl,
        width,
        height,
        upscaleFactor,
        owner: compact?.owner,
        operation: page.slug === "ai-image-upscaler" ? "upscale" : "remove-background",
      });
      const nextTask = data.task as MarketingToolTaskSummary;
      if (compact?.owner || isCurrentAttempt()) {
        writeStorage(lastTaskKey, nextTask.id);
        writeStorage(`${lastTaskKey}:source`, `${nextTask.id}\n${imageUrl}`);
      }
      if (!isCurrentAttempt()) return;
      setTask(nextTask);
      if (nextTask.status === "failed" || nextTask.status === "cancelled") {
        setStatus("failed");
        setError(marketingTaskErrorMessage(nextTask, { failed: copy.errors.generationFailed }));
      } else {
        setStatus(nextTask.status === "succeeded" ? "succeeded" : "polling");
      }
      removeStorage(pendingGenerateKey);
      trackMarketingToolEvent("marketing_tool_generate_accepted", {
        resultCount: nextTask.results?.length ?? 0,
        source: "fixed_operation",
        taskStatus: nextTask.status,
      });
      trackResultReady(nextTask, "submit");
    } catch (submitError) {
      if (!isCurrentAttempt()) return;
      if (submitError instanceof ApiError && submitError.code === "UNAUTHORIZED") {
        requestAuth();
        setStatus("idle");
        return;
      }
      setStatus("failed");
      setError(submitError instanceof Error ? submitError.message : copy.errors.startFailed);
    } finally {
      submittingRef.current = false;
    }
  }, [
    quoteRuntime,
    canSubmit,
    compact?.owner,
    upscaleFactor,
    copy.errors.generationFailed,
    copy.errors.startFailed,
    isSignedIn,
    lastTaskKey,
    page.slug,
    pendingGenerateKey,
    referenceImage?.file,
    requestAuth,
    sessionPending,
    sessionData?.user.id,
    trackMarketingToolEvent,
    trackResultReady,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      generationAttemptRef.current += 1;
      referenceLoadAttempt.current += 1;
      pendingGenerateAttemptRef.current = null;
      removeStorage(pendingGenerateKey);
    };
  }, [pendingGenerateKey]);

  const handleReferenceFileChange = async (file: File | null) => {
    if (!canReplaceMarketingToolReference(submittingRef.current, hasActiveTask)) return;
    const attempt = ++referenceLoadAttempt.current;
    if (!file) {
      setReferenceImage(null);
      setReferenceImageError(null);
      return;
    }
    setReferenceImage(null);
    const result = await readReferenceImageFile(file);
    if (attempt !== referenceLoadAttempt.current || !mountedRef.current || submittingRef.current) {
      if (!result.error) URL.revokeObjectURL(result.previewUrl);
      return;
    }
    if (result.error) {
      setReferenceImage(null);
      setReferenceImageError(copy.errors[result.error]);
      return;
    }
    setReferenceImage(result);
    setReferenceImageError(null);
    setTask(null);
    setStatus("idle");
    setError(null);
  };

  useEffect(() => {
    const shouldSubmit = consumePendingMarketingGeneration(pendingGenerateKey, {
      ready: !sessionPending && isSignedIn && (!authModalOpen || authenticatedCloseRef.current),
      canSubmit,
      expectedToken: pendingGenerateAttemptRef.current,
    });
    if (!shouldSubmit) return;
    setAuthModalOpen(false);
    void submitOperation();
  }, [authModalOpen, canSubmit, isSignedIn, pendingGenerateKey, sessionPending, submitOperation]);

  useEffect(
    () => () => {
      if (referenceImage?.previewUrl) URL.revokeObjectURL(referenceImage.previewUrl);
    },
    [referenceImage?.previewUrl],
  );

  useEffect(() => {
    if (!activeTaskId) return;

    return pollTask(
      () => getMarketingToolTask(activeTaskId),
      (nextTask) => {
        if (!nextTask) return;
        const taskSummary = nextTask as MarketingToolTaskSummary;
        setError(null);
        setTask(taskSummary);
        trackResultReady(taskSummary, "poll");
        if (taskSummary.status === "succeeded") {
          setStatus("succeeded");
        } else if (taskSummary.status === "failed" || taskSummary.status === "cancelled") {
          setStatus("failed");
          setError(
            marketingTaskErrorMessage(taskSummary, { failed: copy.errors.generationFailed }),
          );
        } else {
          setStatus("polling");
        }
      },
      (pollError) =>
        setError(pollError instanceof Error ? pollError.message : copy.errors.refreshFailed),
      2500,
    );
  }, [activeTaskId, copy.errors, trackResultReady]);

  useRestoreMarketingTask({
    ready: !sessionPending && isSignedIn && !task && status !== "submitting",
    ownerKey: lastTaskKey,
    legacyKey: undefined,
    canRestore: () =>
      !submittingRef.current &&
      !(
        pendingGenerateAttemptRef.current &&
        readStorage(pendingGenerateKey) === pendingGenerateAttemptRef.current
      ),
    onRestore: (taskSummary) => {
      setTask(taskSummary);
      if (taskSummary.status === "succeeded") {
        setStatus("succeeded");
        trackMarketingToolEvent("marketing_tool_result_restore", {
          resultCount: taskSummary.results?.length ?? 0,
          source: "local_storage",
          taskStatus: taskSummary.status,
        });
        trackResultReady(taskSummary, "restore");
      } else if (taskSummary.status === "failed" || taskSummary.status === "cancelled") {
        setStatus("failed");
        setError(marketingTaskErrorMessage(taskSummary, { failed: copy.errors.generationFailed }));
      } else {
        setStatus("polling");
      }
    },
  });

  const handleContinue = async () => {
    if (!task || !primaryResult) return;
    setIsContinuing(true);
    setError(null);
    try {
      const data = await continueMarketingToolTask(task.id, primaryResult.mediaId);
      if (!mountedRef.current) return;
      window.location.href = data.canvasUrl;
    } catch (continueError) {
      if (!mountedRef.current) return;
      if (continueError instanceof ApiError && continueError.code === "UNAUTHORIZED") {
        requestAuth();
      } else {
        setError(
          continueError instanceof Error ? continueError.message : copy.errors.openCanvasFailed,
        );
      }
      setIsContinuing(false);
    }
  };

  const handleAuthenticated = useCallback(async () => {
    const attempt = pendingGenerateAttemptRef.current;
    await refetch?.();
    if (!mountedRef.current || pendingGenerateAttemptRef.current !== attempt) return;
    authenticatedCloseRef.current = true;
  }, [refetch]);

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
        onSubmit={submitOperation}
      >
        {page.slug === "ai-image-upscaler" && (
          <UpscaleSettings value={upscaleFactor} onChange={setUpscaleFactor} />
        )}
      </CompactTool>
    );
  const TitleTag = titleLevel;

  return (
    <section
      className="mx-auto w-full max-w-352 scroll-mt-8 px-4 py-12 md:px-6 md:py-16"
      data-testid="fixed-image-operation-tool"
      id="marketing-tool-runner"
      ref={runnerRef}
    >
      <div className="mx-auto max-w-4xl text-center">
        <p className="inline-flex rounded-md border border-border bg-card px-2.5 py-1 font-bold text-[0.68rem]">
          {page.primaryKeyword}
        </p>
        <TitleTag className="mt-5 font-semibold font-serif text-5xl leading-[0.95] md:text-6xl">
          {page.title}
        </TitleTag>
        <p className="mx-auto mt-5 max-w-2xl text-muted-foreground leading-7">{page.description}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-2 text-sm">
          {composerCopy.heroChips.map((chip) => (
            <span
              className="rounded-full border border-border bg-card px-3 py-1.5 text-muted-foreground"
              key={chip}
            >
              {chip}
            </span>
          ))}
        </div>
      </div>

      <div className="public-tool-workbench mt-10 rounded-[1.75rem] border border-border/75 bg-card/45 p-4 shadow-[0_28px_110px_rgba(0,0,0,0.12)]">
        <div className="public-tool-grid" data-testid="fixed-operation-workspace">
          <div className="flex min-w-0 flex-col rounded-[1.35rem] bg-background/70 p-5">
            <div className="mb-4 flex items-center gap-2 text-muted-foreground text-sm">
              <ImageSquareIcon className="h-4 w-4" />
              {copy.referenceUpload.title}
            </div>
            <MarketingToolReferenceUpload
              copy={copy.referenceUpload}
              error={referenceImageError}
              fileName={referenceImage?.fileName ?? null}
              onFileChange={handleReferenceFileChange}
              previewUrl={referenceImage?.previewUrl ?? null}
              size="large"
            />
            <div className="mt-5 flex flex-wrap gap-2 text-xs">
              {composerCopy.operationChips.map((chip) => (
                <span
                  className="rounded-full bg-muted/55 px-2.5 py-1.5 text-muted-foreground"
                  key={chip}
                >
                  {chip}
                </span>
              ))}
            </div>
            <div className="mt-6 flex flex-col gap-3">
              <button
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-60"
                aria-busy={status === "submitting" || hasActiveTask}
                disabled={!canSubmit || sessionPending}
                onClick={() => void submitOperation()}
                type="button"
              >
                {status === "submitting" || hasActiveTask ? (
                  <BerryonLoader size="inline" label={copy.generating} />
                ) : (
                  <SparkleIcon className="h-4 w-4" />
                )}
                {isSignedIn ? composerCopy.generateLabel : composerCopy.signInToGenerateLabel}
              </button>
              <a
                className="inline-flex h-11 items-center justify-center rounded-xl border border-border px-4 font-semibold text-sm"
                href={fullCanvasUrl}
              >
                {copy.openFullCanvas}
              </a>
            </div>
            {submitDisabledReason ? (
              <p className="mt-3 text-muted-foreground text-sm leading-6">{submitDisabledReason}</p>
            ) : null}
          </div>
          <MarketingToolResultPanel
            copy={copy}
            emptyPreview={example ? { alt: example.afterAlt, src: example.afterSrc } : undefined}
            error={error}
            hasActiveTask={hasActiveTask}
            isContinuing={isContinuing}
            modelHref={modelHref}
            onContinue={() => void handleContinue()}
            pageTitle={page.title}
            presentation="workspace"
            primaryResult={primaryResult}
            resultAspectRatio={resultAspectRatio}
            resultLabel={composerCopy.resultLabel}
            status={status}
            task={task}
          />
        </div>
      </div>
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
    </section>
  );
}
