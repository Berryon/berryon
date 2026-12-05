import { CheckCircle, Question, Sparkle } from "@phosphor-icons/react";
import type { DecomposeModel, DecomposeTextMode } from "@repo/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { isTaskCancellable, useTaskCancellable } from "@/hooks/use-task-cancellable";
import { ApiError } from "@/lib/api";
import { authClient, getCurrentUserId, useSession } from "@/lib/auth-client";
import { promptFirstPurchase } from "@/lib/first-purchase";
import {
  applyLayerizeDraft,
  clearLayerizeDraft,
  type LayerizeDraft,
  type LayerizeDraftLayer,
  readLayerizeDraft,
  updateLayerizeDraft,
  writeLayerizeDraft,
} from "@/lib/layerize-draft";
import {
  cancelMarketingToolTask,
  continueMarketingToolTask,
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
import { layerizeInteractiveCopy } from "../../../marketing/data/locales/layerize-interactive";
import type { MarketingLocale } from "../../../marketing/lib/i18n";
import type { MarketingToolTaskSummary } from "../../../marketing/lib/marketing-tools-api";

// Keep the existing browser key so previously opened tasks still resume.
const LAST_TASK_KEYS: Record<DecomposeModel, string> = {
  "seedream-5-pro": "berryon-marketing-tool:seedream-5-pro-layerize:last-task-id",
  "bria-ad-delayer": "berryon-marketing-tool:bria-ad-delayer:last-task-id",
};
const DEFAULT_CREDIT_CAP = 32;
function initialModel(): DecomposeModel {
  if (typeof window !== "undefined") {
    const value = new URLSearchParams(window.location.search).get("model");
    if (value === "bria-ad-delayer") return value;
  }
  return "seedream-5-pro";
}

function readLastTask(model: DecomposeModel) {
  try {
    return window.localStorage.getItem(LAST_TASK_KEYS[model]);
  } catch {
    return null;
  }
}

function writeLastTask(model: DecomposeModel, taskId: string | null) {
  try {
    if (taskId) window.localStorage.setItem(LAST_TASK_KEYS[model], taskId);
    else window.localStorage.removeItem(LAST_TASK_KEYS[model]);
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
  const [model, setModel] = useState<DecomposeModel>(initialModel());
  const [textMode, setTextMode] = useState<DecomposeTextMode>("font");
  const [draft, setDraft] = useState<LayerizeDraft | null>(null);
  const [draftPersisted, setDraftPersisted] = useState(true);
  const [isContinuing, setIsContinuing] = useState(false);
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
  const activeTaskId = task?.id;
  const sourceLayers = getMarketingLayerResults(task);
  const activeDraft = draft?.taskId === task?.id ? draft : null;
  const layers = applyLayerizeDraft(sourceLayers, activeDraft);
  const toolCopy = layerizeInteractiveCopy[locale];
  const creditCap = model === "bria-ad-delayer" ? 40 : (offer?.userChargeCap ?? DEFAULT_CREDIT_CAP);
  const { trackMarketingToolEvent, trackResultReady } = useMarketingToolAnalytics({
    creditsEstimate: creditCap,
    isSignedIn,
    locale,
    modelId: model,
    selectedPrompt: undefined,
    toolSlug: model === "bria-ad-delayer" ? "bria-ad-delayer" : "image-layer-separator",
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

  const applyTask = useCallback(
    (nextTask: MarketingToolTaskSummary) => {
      if (!nextTask.id?.trim()) {
        submittingRef.current = false;
        setTask(null);
        setStatus("failed");
        setError(toolCopy.taskCreateFailed);
        return false;
      }
      setTask(nextTask);
      const nextStatus = taskStatus(nextTask);
      submittingRef.current = nextStatus === "polling";
      setStatus(nextStatus);
      let failureMessage: string | null = null;
      if (nextStatus === "failed") {
        failureMessage = nextTask.errorMessage || toolCopy.taskFailed;
        if (nextTask.status === "cancelled" && !nextTask.errorMessage) {
          failureMessage = toolCopy.taskCancelled;
        }
      }
      setError(failureMessage);
      return true;
    },
    [toolCopy],
  );

  useEffect(() => {
    void refreshOffer();
  }, [refreshOffer]);

  useEffect(() => {
    setDraft(activeTaskId ? readLayerizeDraft(activeTaskId) : null);
    setDraftPersisted(true);
  }, [activeTaskId]);

  useEffect(() => {
    if (
      !isSignedIn ||
      task ||
      status === "submitting" ||
      pendingRef.current ||
      submittingRef.current
    )
      return;
    const savedTaskId = readLastTask(model);
    if (!savedTaskId || restoredTaskRef.current === savedTaskId) return;
    restoredTaskRef.current = savedTaskId;
    const operation = operationRef.current;
    let cancelled = false;
    void getMarketingToolTask(savedTaskId)
      .then((restoredTask) => {
        if (cancelled || operation !== operationRef.current) return;
        if (!restoredTask) {
          writeLastTask(model, null);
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
      if (restoredTaskRef.current === savedTaskId) restoredTaskRef.current = null;
    };
  }, [applyTask, isSignedIn, model, status, task]);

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
        setError(pollError instanceof Error ? pollError.message : toolCopy.refreshFailed);
      },
      2500,
    );
  }, [applyTask, refreshOffer, task, toolCopy.refreshFailed, trackResultReady]);

  useEffect(
    () => () => {
      if (referenceImage?.previewUrl) URL.revokeObjectURL(referenceImage.previewUrl);
    },
    [referenceImage?.previewUrl],
  );

  const selectFile = async (file: File | null) => {
    if (submittingRef.current || busy) return;
    cancelAuth();
    const operation = ++operationRef.current;
    if (!file) {
      setReferenceImage(null);
      setReferenceImageError(null);
      return;
    }
    setReferenceImage(null);
    const result = await readReferenceImageFile(file);
    if (operation !== operationRef.current || !mountedRef.current || submittingRef.current) {
      if (!result.error) URL.revokeObjectURL(result.previewUrl);
      return;
    }
    if (result.error) {
      setReferenceImage(null);
      setReferenceImageError(toolCopy[result.error]);
      return;
    }
    writeLastTask(model, null);
    restoredTaskRef.current = null;
    setReferenceImage(result);
    setReferenceImageError(null);
    setTask(null);
    setDraft(null);
    setDraftPersisted(true);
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
    async (file: File, userId = session?.user.id) => {
      if (!mountedRef.current || submittingRef.current || active) return;
      if (!userId) {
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
        const freshOffer = model === "seedream-5-pro" ? await getMarketingLayerizeOffer() : null;
        if (getCurrentUserId() !== userId) {
          throw new ApiError("Unauthorized", "UNAUTHORIZED", undefined, 401);
        }
        const isComplimentary = freshOffer?.complimentaryAvailable === true;
        if (!isComplimentary && (await promptFirstPurchase(userId))) {
          submittingRef.current = false;
          if (mountedRef.current && operation === operationRef.current) setStatus("idle");
          return;
        }
        if (!mountedRef.current || operation !== operationRef.current) return;
        const imageUrl = await uploadMarketingToolImage(file);
        if (!mountedRef.current || operation !== operationRef.current) return;
        const data = await runMarketingLayerize(imageUrl, { model, textMode });
        if (!mountedRef.current || operation !== operationRef.current) return;
        if (!applyTask(data.task)) return;
        writeLastTask(model, data.task.id);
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
        setError(submitError instanceof Error ? submitError.message : toolCopy.startFailed);
      }
    },
    [
      active,
      applyTask,
      session?.user.id,
      model,
      refreshOffer,
      requestAuth,
      textMode,
      toolCopy.startFailed,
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
      if (!cancelledTask) throw new Error(toolCopy.cancelFailed);
      applyTask(cancelledTask);
      if (cancelledTask.status === "cancelled") {
        writeLastTask(model, null);
        restoredTaskRef.current = null;
        void refreshOffer();
      }
    } catch (cancelError) {
      if (!mountedRef.current) return;
      setError(cancelError instanceof Error ? cancelError.message : toolCopy.cancelFailed);
    } finally {
      cancellingRef.current = false;
      if (mountedRef.current) setCancelling(false);
    }
  }, [applyTask, cancellableTask, model, refreshOffer, task?.id, toolCopy.cancelFailed]);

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
      await submit(intent.file, refreshed.data.user.id);
    }
  };

  const changeModel = (nextModel: DecomposeModel) => {
    if (nextModel === model || busy) return;
    trackMarketingToolEvent("marketing_tool_model_select", {
      creditsEstimate:
        nextModel === "bria-ad-delayer" ? 40 : (offer?.userChargeCap ?? DEFAULT_CREDIT_CAP),
      modelId: nextModel,
      source: "layerize_tool",
    });
    operationRef.current += 1;
    submittingRef.current = false;
    restoredTaskRef.current = null;
    setModel(nextModel);
    setTask(null);
    setStatus("idle");
    setError(null);
    setIsContinuing(false);
    const url = new URL(window.location.href);
    url.searchParams.set("model", nextModel);
    window.history.replaceState(window.history.state, "", url);
  };

  const changeLayer = (patch: LayerizeDraftLayer) => {
    if (!task) return;
    const current = draft?.taskId === task.id ? draft : readLayerizeDraft(task.id);
    const nextDraft = updateLayerizeDraft(task.id, current, patch);
    setDraft(nextDraft);
    const persisted = writeLayerizeDraft(nextDraft);
    setDraftPersisted(persisted);
    if (!persisted) setError(toolCopy.saveFailed);
  };

  const resetEdits = () => {
    if (!task) return;
    if (!clearLayerizeDraft(task.id)) {
      setDraftPersisted(false);
      setError(toolCopy.saveFailed);
      return;
    }
    setDraft(null);
    setDraftPersisted(true);
  };

  const continueInCanvas = async () => {
    if (!task || isContinuing) return;
    if (activeDraft?.layers.length && !draftPersisted) {
      setError(toolCopy.saveFailed);
      return;
    }
    setIsContinuing(true);
    setError(null);
    try {
      trackMarketingToolEvent("marketing_tool_continue", { source: "layerize_tool" });
      const data = await continueMarketingToolTask(task.id);
      window.location.assign(data.canvasUrl);
    } catch (continueError) {
      setError(continueError instanceof Error ? continueError.message : toolCopy.canvasFailed);
      setIsContinuing(false);
    }
  };

  let OfferIcon = Question;
  let offerTitle: string = toolCopy.seedreamBilling;
  if (model === "bria-ad-delayer") offerTitle = toolCopy.briaBilling;
  else if (isSignedIn && !offer) offerTitle = toolCopy.checkingOffer;
  else if (offer?.complimentaryAvailable) {
    OfferIcon = CheckCircle;
    offerTitle = toolCopy.firstFree;
  } else if (offer) {
    offerTitle = toolCopy.layersCharged;
  }

  let submitLabel: string = isSignedIn ? toolCopy.split : toolCopy.signIn;
  if (status === "submitting") submitLabel = toolCopy.uploading;
  else if (active) submitLabel = toolCopy.separating;
  else if (status === "failed") submitLabel = toolCopy.retry;

  const categoryPage = presentation === "category";
  const sectionTitle = categoryPage ? toolCopy.categoryTitle : toolCopy.modelTitle;
  const sectionBody = categoryPage
    ? toolCopy.categoryBody
    : toolCopy.modelBody.replace(
        "{model}",
        model === "bria-ad-delayer" ? toolCopy.bria : toolCopy.seedream,
      );

  return (
    <section
      className="relative mx-auto w-full max-w-7xl scroll-mt-24 px-4 py-12 md:px-6 md:py-20"
      data-testid="layerize-interactive-tool"
      id="try-layerize"
    >
      {!categoryPage && (
        <div className="mb-8 grid gap-5 lg:grid-cols-[0.78fr_1.22fr] lg:items-end">
          <div>
            <p className="text-[13px] text-muted-foreground">
              {categoryPage ? toolCopy.eyebrowCategory : toolCopy.eyebrowModel}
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

      <div className="public-tool-workbench overflow-hidden rounded-[1.75rem] border border-border bg-card">
        <div className="public-tool-grid p-4 lg:p-5">
          <div className="rounded-2xl border border-border bg-muted p-4 sm:p-5">
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5 text-xs">
                <span className="font-medium">{toolCopy.model}</span>
                <Select
                  disabled={busy}
                  onValueChange={(value) => changeModel(value as DecomposeModel)}
                  value={model}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="seedream-5-pro">{toolCopy.seedream}</SelectItem>
                    <SelectItem value="bria-ad-delayer">{toolCopy.bria}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {model === "bria-ad-delayer" ? (
                <div className="grid gap-1.5 text-xs">
                  <span className="font-medium">{toolCopy.textMode}</span>
                  <Select
                    disabled={busy}
                    onValueChange={(value) => setTextMode(value as DecomposeTextMode)}
                    value={textMode}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="font">{toolCopy.font}</SelectItem>
                      <SelectItem value="svg">{toolCopy.svg}</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-muted-foreground">
                    {textMode === "font" ? toolCopy.fontHint : toolCopy.svgHint}
                  </span>
                </div>
              ) : null}
            </div>
            <LayerizeUploadPanel
              disabled={busy}
              error={referenceImageError}
              fileName={referenceImage?.fileName ?? null}
              locale={locale}
              onFileChange={selectFile}
              previewUrl={referenceImage?.previewUrl ?? null}
            />
            <div className="mt-5 rounded-xl border border-border bg-card p-3.5">
              <div className="flex items-start gap-3">
                <OfferIcon className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold text-sm">{offerTitle}</p>
                  {model === "seedream-5-pro" ? (
                    <p className="mt-1 text-muted-foreground text-xs leading-5">
                      {toolCopy.paidDetail.replace("{credits}", String(creditCap))}
                    </p>
                  ) : null}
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
                <BerryonLoader size="inline" />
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
            hasEdits={Boolean(activeDraft?.layers.length)}
            isContinuing={isContinuing}
            layers={layers}
            modelLabel={model === "bria-ad-delayer" ? toolCopy.bria : toolCopy.seedream}
            onCancel={cancelTask}
            onContinue={() => void continueInCanvas()}
            onDownload={() =>
              trackMarketingToolEvent("marketing_tool_download", { source: "layerize_tool" })
            }
            onLayerChange={changeLayer}
            onReset={resetEdits}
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
        toolSlug={model === "bria-ad-delayer" ? "bria-ad-delayer" : "image-layer-separator"}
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
