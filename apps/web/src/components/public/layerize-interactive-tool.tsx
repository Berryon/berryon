import { CheckCircle, Question, Sparkle, SpinnerGap } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { isTaskCancellable, useTaskCancellable } from "@/hooks/use-task-cancellable";
import { ApiError } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";
import {
  cancelMarketingToolTask,
  getMarketingLayerizeOffer,
  getMarketingLayerResults,
  getMarketingToolTask,
  runMarketingLayerize,
  uploadMarketingToolImage,
} from "@/lib/marketing-tool-client";
import { pollTask } from "@/lib/poll-task";
import { LayerizeResultPanel } from "../../../marketing/components/marketing/LayerizeResultPanel";
import { LayerizeUploadPanel } from "../../../marketing/components/marketing/LayerizeUploadPanel";
import type { LayerizeToolStatus } from "../../../marketing/components/marketing/layerize-tool-types";
import { MarketingAuthModal } from "../../../marketing/components/marketing/MarketingAuthModal";
import { MarketingToolHistory } from "../../../marketing/components/marketing/MarketingToolHistory";
import {
  type ReferenceImageState,
  readReferenceImageFile,
} from "../../../marketing/components/marketing/marketing-tool-reference-image";
import { useMarketingToolAnalytics } from "../../../marketing/components/marketing/useMarketingToolAnalytics";
import { componentCopy } from "../../../marketing/data/locales/components";
import type { MarketingLocale } from "../../../marketing/lib/i18n";
import type { MarketingToolTaskSummary } from "../../../marketing/lib/marketing-tools-api";

// Keep the existing browser key so previously opened tasks still resume.
const LAST_TASK_KEY = "berryon-marketing-tool:seedream-5-pro-layerize:last-task-id";
const DEFAULT_CREDIT_CAP = 32;
const referenceErrors = {
  referenceReadFailed: "We could not read that image. Please try another file.",
  referenceTooLarge: "Please use an image smaller than 20 MB.",
  referenceTypeUnsupported: "Please use a PNG, JPG, or WebP image.",
} as const;

function readLastTask() {
  try {
    return window.localStorage.getItem(LAST_TASK_KEY);
  } catch {
    return null;
  }
}

function writeLastTask(taskId: string | null) {
  try {
    if (taskId) window.localStorage.setItem(LAST_TASK_KEY, taskId);
    else window.localStorage.removeItem(LAST_TASK_KEY);
  } catch {
    // Task persistence is optional.
  }
}

function taskStatus(task: MarketingToolTaskSummary): LayerizeToolStatus {
  if (task.status === "succeeded") return "succeeded";
  if (task.status === "failed" || task.status === "cancelled") return "failed";
  return "polling";
}

export function LayerizeInteractiveTool({
  locale = "en",
  presentation = "model",
}: {
  locale?: MarketingLocale;
  presentation?: "category" | "model";
}) {
  const { data: session, isPending: sessionPending, refetch } = useSession();
  const [authIntent, setAuthIntent] = useState<{ file: File } | null>(null);
  const pendingRef = useRef<{ file: File } | null>(null);
  const submittingRef = useRef(false);
  const cancellingRef = useRef(false);
  const mountedRef = useRef(true);
  const operationRef = useRef(0);
  const restoredTaskRef = useRef<string | null>(null);
  const [referenceImage, setReferenceImage] = useState<ReferenceImageState | null>(null);
  const [referenceImageError, setReferenceImageError] = useState<string | null>(null);
  const [task, setTask] = useState<MarketingToolTaskSummary | null>(null);
  const [status, setStatus] = useState<LayerizeToolStatus>("idle");
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offer, setOffer] = useState<Awaited<ReturnType<typeof getMarketingLayerizeOffer>> | null>(
    null,
  );
  const isSignedIn = Boolean(session);
  const active = task?.status === "queued" || task?.status === "running";
  const cancellableTask = task ? (task as Parameters<typeof useTaskCancellable>[0]) : undefined;
  const runningCancelEligible = useTaskCancellable(cancellableTask);
  const canCancel = task?.status === "queued" || runningCancelEligible;
  const busy = status === "submitting" || active;
  const layers = getMarketingLayerResults(task);
  const { trackMarketingToolEvent, trackResultReady } = useMarketingToolAnalytics({
    isSignedIn,
    locale,
    selectedPrompt: undefined,
    toolSlug: "image-layer-separator",
  });

  const cancelAuth = useCallback(() => {
    pendingRef.current = null;
    setAuthIntent(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      pendingRef.current = null;
      operationRef.current += 1;
    };
  }, []);

  const refreshOffer = useCallback(async () => {
    if (!isSignedIn) return;
    try {
      const nextOffer = await getMarketingLayerizeOffer();
      if (mountedRef.current) setOffer(nextOffer);
    } catch {
      // Billing remains enforced by the API.
    }
  }, [isSignedIn]);

  const applyTask = useCallback((nextTask: MarketingToolTaskSummary) => {
    if (!nextTask.id?.trim()) {
      submittingRef.current = false;
      setTask(null);
      setStatus("failed");
      setError("The task could not be created.");
      return false;
    }
    setTask(nextTask);
    const nextStatus = taskStatus(nextTask);
    submittingRef.current = nextStatus === "polling";
    setStatus(nextStatus);
    let failureMessage: string | null = null;
    if (nextStatus === "failed") {
      failureMessage = nextTask.errorMessage || "The layer separation did not finish.";
      if (nextTask.status === "cancelled" && !nextTask.errorMessage) {
        failureMessage = "The task was cancelled.";
      }
    }
    setError(failureMessage);
    return true;
  }, []);

  useEffect(() => {
    void refreshOffer();
  }, [refreshOffer]);

  useEffect(() => {
    if (
      !isSignedIn ||
      task ||
      status === "submitting" ||
      pendingRef.current ||
      submittingRef.current
    )
      return;
    const savedTaskId = readLastTask();
    if (!savedTaskId || restoredTaskRef.current === savedTaskId) return;
    restoredTaskRef.current = savedTaskId;
    const operation = operationRef.current;
    let cancelled = false;
    void getMarketingToolTask(savedTaskId)
      .then((restoredTask) => {
        if (cancelled || operation !== operationRef.current) return;
        if (!restoredTask) {
          writeLastTask(null);
          restoredTaskRef.current = null;
          submittingRef.current = false;
          setTask(null);
          setStatus("idle");
          setError(null);
          return;
        }
        applyTask(restoredTask);
      })
      .catch(() => {
        if (!cancelled && operation === operationRef.current) restoredTaskRef.current = null;
      });
    return () => {
      cancelled = true;
    };
  }, [applyTask, isSignedIn, status, task]);

  useEffect(() => {
    if (!task?.id?.trim() || (task.status !== "queued" && task.status !== "running")) return;
    return pollTask(
      () => getMarketingToolTask(task.id),
      (nextTask) => {
        setError(null);
        applyTask(nextTask);
        trackResultReady(nextTask, "poll");
        if (nextTask.status === "succeeded") void refreshOffer();
      },
      (pollError) => {
        setError(pollError instanceof Error ? pollError.message : "Could not refresh the task.");
      },
      2500,
    );
  }, [applyTask, refreshOffer, task, trackResultReady]);

  useEffect(
    () => () => {
      if (referenceImage?.previewUrl) URL.revokeObjectURL(referenceImage.previewUrl);
    },
    [referenceImage?.previewUrl],
  );

  const selectFile = (file: File | null) => {
    if (submittingRef.current || busy) return;
    cancelAuth();
    operationRef.current += 1;
    if (!file) {
      setReferenceImage(null);
      setReferenceImageError(null);
      return;
    }
    const result = readReferenceImageFile(file);
    if (result.error) {
      setReferenceImage(null);
      setReferenceImageError(referenceErrors[result.error]);
      return;
    }
    writeLastTask(null);
    restoredTaskRef.current = null;
    setReferenceImage(result);
    setReferenceImageError(null);
    setTask(null);
    setStatus("idle");
    setError(null);
  };

  const requestAuth = useCallback(
    (file: File) => {
      const intent = { file };
      pendingRef.current = intent;
      setAuthIntent(intent);
      setError(null);
      setStatus("idle");
      trackMarketingToolEvent("marketing_tool_login_required", { source: "layerize_tool" });
    },
    [trackMarketingToolEvent],
  );

  const submit = useCallback(
    async (file: File, authenticated = isSignedIn) => {
      if (!mountedRef.current || submittingRef.current || active) return;
      if (!authenticated) {
        requestAuth(file);
        return;
      }
      submittingRef.current = true;
      const operation = ++operationRef.current;
      pendingRef.current = null;
      setAuthIntent(null);
      setStatus("submitting");
      setError(null);
      setTask(null);
      trackMarketingToolEvent("marketing_tool_generate_submit", { source: "layerize_tool" });
      try {
        const imageUrl = await uploadMarketingToolImage(file);
        if (!mountedRef.current || operation !== operationRef.current) return;
        const data = await runMarketingLayerize(imageUrl);
        if (!mountedRef.current || operation !== operationRef.current) return;
        if (!applyTask(data.task)) return;
        writeLastTask(data.task.id);
        trackMarketingToolEvent("marketing_tool_generate_accepted", {
          resultCount: data.task.results?.length ?? 0,
          source: "layerize_tool",
          taskStatus: data.task.status,
        });
        trackResultReady(data.task, "submit");
        if (data.task.status === "succeeded") void refreshOffer();
      } catch (submitError) {
        if (!mountedRef.current || operation !== operationRef.current) return;
        submittingRef.current = false;
        if (submitError instanceof ApiError && submitError.code === "UNAUTHORIZED") {
          requestAuth(file);
          return;
        }
        setStatus("failed");
        trackMarketingToolEvent("marketing_tool_generate_error", {
          errorCode: submitError instanceof ApiError ? submitError.code : null,
          source: "layerize_tool",
        });
        setError(
          submitError instanceof Error
            ? submitError.message
            : "We could not start the layer separation.",
        );
      }
    },
    [
      active,
      applyTask,
      isSignedIn,
      refreshOffer,
      requestAuth,
      trackMarketingToolEvent,
      trackResultReady,
    ],
  );

  const cancelTask = useCallback(async () => {
    const taskId = task?.id?.trim();
    if (
      !taskId ||
      !isTaskCancellable(cancellableTask) ||
      cancellableTask?.cancellationRequestedAt ||
      cancellingRef.current
    )
      return;
    cancellingRef.current = true;
    setCancelling(true);
    setError(null);
    try {
      const cancelledTask = await cancelMarketingToolTask(taskId);
      if (!mountedRef.current) return;
      if (!cancelledTask) throw new Error("The task could not be cancelled.");
      applyTask(cancelledTask);
      if (cancelledTask.status === "cancelled") {
        writeLastTask(null);
        restoredTaskRef.current = null;
        void refreshOffer();
      }
    } catch (cancelError) {
      if (!mountedRef.current) return;
      setError(
        cancelError instanceof Error ? cancelError.message : "The task could not be cancelled.",
      );
    } finally {
      cancellingRef.current = false;
      if (mountedRef.current) setCancelling(false);
    }
  }, [applyTask, cancellableTask, refreshOffer, task?.id]);

  useEffect(() => {
    const intent = pendingRef.current;
    if (!sessionPending && isSignedIn && intent) void submit(intent.file);
  }, [isSignedIn, sessionPending, submit]);

  const handleAuthenticated = async () => {
    const intent = authIntent;
    if (!intent || pendingRef.current !== intent || !mountedRef.current) return;
    const refreshed = await authClient.getSession();
    if (refreshed.data?.session && pendingRef.current === intent && mountedRef.current) {
      void refetch();
      trackMarketingToolEvent("marketing_tool_authenticated", { source: "layerize_auth_modal" });
      await submit(intent.file, true);
    }
  };

  const creditCap = offer?.userChargeCap ?? DEFAULT_CREDIT_CAP;
  let OfferIcon = Question;
  let offerTitle = "First successful split free for eligible accounts";
  if (isSignedIn && !offer) offerTitle = "Checking your Layerize offer…";
  if (offer?.complimentaryAvailable) {
    OfferIcon = CheckCircle;
    offerTitle = "Your first successful split is free";
  } else if (offer) {
    offerTitle = "Charged by the layers created";
  }

  let submitLabel = isSignedIn ? "Split into layers" : "Sign in to split";
  if (status === "submitting") submitLabel = "Uploading image…";
  else if (active) submitLabel = "Separating layers…";
  else if (status === "failed") submitLabel = "Try again";

  const categoryPage = presentation === "category";
  const sectionTitle = categoryPage
    ? "Drop one image. Get editable layers."
    : "Drop one image. Get the layers.";
  const sectionBody = categoryPage
    ? "Run the production layer-separation workflow without leaving this page. Sign-in is required when you start the split so uploads, first-run offers, and credits are protected."
    : "Run the production Seedream 5 Pro Layerize model without leaving this page. Sign-in is required when you start the split so uploads, first-run offers, and credits are protected.";

  return (
    <section
      className="relative mx-auto w-full max-w-352 scroll-mt-24 px-4 py-12 md:px-6 md:py-20"
      data-testid="layerize-interactive-tool"
      id="try-layerize"
    >
      {!categoryPage && (
        <div className="mb-8 grid gap-5 lg:grid-cols-[0.78fr_1.22fr] lg:items-end">
          <div>
            <p className="text-[13px] text-muted-foreground">
              {categoryPage ? "TRY THE IMAGE LAYER SEPARATOR" : "TRY THE REAL MODEL"}
            </p>
            <h2 className="mt-4 font-serif text-4xl leading-tight tracking-[-0.03em] md:text-5xl">
              {sectionTitle}
            </h2>
          </div>
          <p className="max-w-2xl text-muted-foreground text-sm leading-7 lg:justify-self-end">
            {sectionBody}
          </p>
        </div>
      )}

      <div className="overflow-hidden rounded-[1.75rem] border border-border bg-card">
        <div className="grid gap-4 p-4 lg:grid-cols-[minmax(240px,0.65fr)_minmax(0,1.65fr)] lg:p-5">
          <div className="rounded-2xl border border-border bg-muted p-4 sm:p-5">
            <LayerizeUploadPanel
              disabled={busy}
              error={referenceImageError}
              fileName={referenceImage?.fileName ?? null}
              onFileChange={selectFile}
              previewUrl={referenceImage?.previewUrl ?? null}
            />
            <div className="mt-5 rounded-xl border border-border bg-card p-3.5">
              <div className="flex items-start gap-3">
                <OfferIcon className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold text-sm">{offerTitle}</p>
                  <p className="mt-1 text-muted-foreground text-xs leading-5">
                    Paid runs reserve up to {creditCap} credits. You are charged only for the layers
                    created; the rest is returned automatically.
                  </p>
                </div>
              </div>
            </div>
            <button
              className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 font-medium text-primary-foreground text-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-55"
              disabled={!referenceImage?.file || busy || sessionPending}
              onClick={() => referenceImage?.file && void submit(referenceImage.file)}
              type="button"
            >
              {busy ? (
                <SpinnerGap className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkle className="h-4 w-4" weight="fill" />
              )}
              {submitLabel}
            </button>
          </div>
          <LayerizeResultPanel
            locale={locale}
            canCancel={canCancel}
            cancelling={cancelling}
            cancellationRequested={Boolean(task?.cancellationRequestedAt)}
            error={error}
            layers={layers}
            onCancel={cancelTask}
            status={status}
            taskId={active ? task.id : null}
          />
        </div>
      </div>
      <MarketingToolHistory
        isSignedIn={isSignedIn}
        locale={locale}
        selectedTaskId={task?.id}
        selectedTaskStatus={task?.status}
        toolSlug="image-layer-separator"
      />
      <MarketingAuthModal
        copy={componentCopy[locale].marketingToolRunner.auth}
        onAuthenticated={handleAuthenticated}
        onOpenChange={(open) => {
          if (!open && pendingRef.current === authIntent) cancelAuth();
        }}
        open={Boolean(authIntent)}
      />
    </section>
  );
}
