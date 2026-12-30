import {
  compactNodeFlowRun,
  type FlowRunList,
  type NodeFlowDocument,
  type NodeFlowRunRecord,
  type NodeFlowSubmission,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useBlocker } from "react-router";
import { toast } from "sonner";
import { useConfirm } from "@/components/common/dialogs";
import { useUpdateProject } from "@/hooks/use-projects";
import { ApiError, quietApi } from "@/lib/api";
import { getApiKeyNeed, getDesktopAiNeed } from "@/lib/api-keys";
import { useSession } from "@/lib/auth-client";
import { useCostLabel } from "@/lib/billing-display";
import { createCanvasSaveQueue, saveBeforeCanvasDeparture } from "@/lib/canvas-save-queue";
import { isDesktopCloud, refreshDesktopBalance } from "@/lib/desktop-account";
import { promptFirstPurchase } from "@/lib/first-purchase";
import {
  submitImageTask,
  submitNodeFlowImageEdit,
  submitVideoTask,
} from "@/lib/generation-task-submissions";
import {
  beginNodeFlowRun,
  createNodeFlowSubmission,
  editIdleNodeFlow,
  failNodeFlowSubmission,
  getNodeFlowRun,
  isNodeFlowRunActive,
  restoreNodeFlowDocument,
} from "@/lib/node-flow";
import { readNodeFlowBatchResultMode } from "@/lib/node-flow-batch-result-preferences";
import { interpretNodeFlowCancelTasks, type NodeFlowCancelOutcome } from "@/lib/node-flow-cancel";
import { type ImageEditIntent, prepareNodeFlowImageEdit } from "@/lib/node-flow-image-operation";
import {
  applySettledNodeFlowTask,
  openNodeFlowDocument,
  settleNodeFlowLayout,
} from "@/lib/node-flow-placement";
import { quoteNodeFlowRequest } from "@/lib/node-flow-quote";
import { markNodeFlowRunCancelRequested } from "@/lib/node-flow-run-lifecycle";
import {
  createNodeFlowSaveRetry,
  equalNodeFlowSaveSnapshot,
  rebaseFlowResults,
} from "@/lib/node-flow-save-retry";
import { isProjectRealtimeConnected, subscribeProjectRealtime } from "@/lib/project-realtime";
import { CanvasSaveTimeoutError, runWithSaveTimeout } from "@/lib/save-timeout";
import { useInputUploads } from "@/stores/use-input-uploads";

export interface NodeFlowRunOutcome {
  status: "submitted" | "blocked" | "failed";
  runId?: string;
  taskId?: string | null;
  error?: string;
  errorCode?: string | null;
  quoteMicroUsd?: number;
}

export interface NodeFlowRunApproval {
  imageEdit?: ImageEditIntent;
  requoteRunId?: string;
  submissionId?: string;
  approvedMicroUsd?: number;
  signal?: AbortSignal;
  check?: () => "changed" | "missing" | null;
}

export interface UseNodeFlowOptions {
  server?: {
    list: FlowRunList | undefined;
    updatedAt: number;
    owned: ReadonlySet<string>;
    read: () => Promise<{ name: string; document: NodeFlowDocument; runs: FlowRunList["runs"] }>;
  };
  billingEnabled?: boolean;
  paused?: boolean;
}

interface TitleSaveOutcome {
  sequence: number;
  value: string;
  saved: boolean;
  confirmedTitle: string;
}

export function useNodeFlow(
  projectId: string,
  initial: NodeFlowDocument,
  initialTitle: string,
  options: UseNodeFlowOptions = {},
) {
  const billingEnabled = options.billingEnabled ?? true;
  // The hidden editor stays mounted during identity checks. Queued work must consult the
  // latest access state, including after awaiting a previous save or submission.
  const paused = options.paused ?? false;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const { t } = useTranslation("nodeFlow");
  const confirmPrice = useConfirm();
  const costLabel = useCostLabel();
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  // A PATCH that never settles is an unconfirmed save, not a confirmed one: time it out so
  // the existing retry/persistFailed path runs instead of leaving saving stuck forever.
  const SAVE_TIMEOUT_MS = 20_000;
  const [document, setDocument] = useState(() => openNodeFlowDocument(initial));
  const [title, setTitle] = useState(initialTitle);
  const currentTitle = useRef(initialTitle);
  const confirmedTitle = useRef(initialTitle);
  const current = useRef(document);
  const server = useRef(options.server);
  server.current = options.server;
  const [historyEpoch, setHistoryEpoch] = useState(0);
  const revision = useRef(initial.revision);
  const confirmedDocument = useRef(initial);
  type SaveAttempt = {
    snapshot: NodeFlowDocument;
    name?: string;
    titleSequence?: number;
    unconfirmed?: boolean;
  };
  const pendingAttempt = useRef<SaveAttempt | null>(null);
  const titleSaves = useRef(new Set<Promise<boolean>>());
  const retry = useRef<ReturnType<typeof createNodeFlowSaveRetry> | null>(null);
  const savingTasks = useRef(0);
  const [queue] = useState(() => {
    const value = createCanvasSaveQueue();
    if (restoreNodeFlowDocument(initial) !== initial) value.markDirty();
    return value;
  });
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saving, setSaving] = useState(false);
  const [persistFailed, setPersistFailed] = useState(false);
  const [titleUnconfirmed, setTitleUnconfirmed] = useState(false);
  const [titleSaving, setTitleSaving] = useState(false);
  const titleSaveSequence = useRef(0);
  const [titleSaveOutcome, setTitleSaveOutcome] = useState<TitleSaveOutcome | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const conflictRef = useRef(false);
  const [submittingNodeIds, setSubmittingNodeIds] = useState<string[]>([]);
  const submittingNodesRef = useRef(new Set<string>());
  const admissionQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const [cancellingTasks, setCancellingTasks] = useState(0);
  const cancellingRef = useRef(0);
  const busy = submittingNodeIds.length > 0 || cancellingTasks > 0;
  const busyRef = useRef(false);
  busyRef.current = submittingNodesRef.current.size > 0 || cancellingRef.current > 0;
  const uncommittedDraft = useRef(false);
  const mounted = useRef(true);
  const [pollingError, setPollingError] = useState<string | null>(null);
  const { mutateAsync: updateProject, confirmUpdate } = useUpdateProject({
    quiet: true,
    networkMode: "always",
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      retry.current?.dispose();
      retry.current = null;
    };
  }, []);

  const onLayoutSettled = useRef<
    ((before: NodeFlowDocument, after: NodeFlowDocument) => void) | null
  >(null);
  const applyTask = useCallback(
    (
      doc: NodeFlowDocument,
      runId: string,
      task: Parameters<typeof applySettledNodeFlowTask>[2],
    ) => {
      const next = applySettledNodeFlowTask(doc, runId, task, {
        batchResultMode: readNodeFlowBatchResultMode(),
      });
      onLayoutSettled.current?.(doc, next);
      return next;
    },
    [],
  );

  const change = useCallback(
    (update: (value: NodeFlowDocument) => NodeFlowDocument) => {
      if (!mounted.current || conflictRef.current) return;
      const next = update(current.current);
      if (next === current.current) return;
      current.current = next;
      queue.markDirty();
      setDocument(next);
    },
    [queue],
  );

  const updateViewport = useCallback((viewport: NodeFlowDocument["viewport"]) => {
    if (!mounted.current || conflictRef.current) return;
    const prev = current.current.viewport;
    if (prev.x === viewport.x && prev.y === viewport.y && prev.zoom === viewport.zoom) return;
    const next = { ...current.current, viewport, viewportInitialized: true };
    current.current = next;
    setDocument(next);
  }, []);

  const hydrateClipDuration = useCallback((nodeId: string, mediaUrl: string, duration: number) => {
    if (!mounted.current || conflictRef.current) return;
    if (!Number.isFinite(duration) || duration <= 0 || duration > 100_000) return;
    const doc = current.current;
    const source = doc.nodes.find((node) => node.id === nodeId);
    if (!source?.media || source.media.duration || source.media.url !== mediaUrl) return;
    const updated = { ...source, media: { ...source.media, duration } };
    const next = {
      ...doc,
      nodes: doc.nodes.map((node) => (node.id === nodeId ? updated : node)),
    };
    current.current = next;
    setDocument(next);
  }, []);

  // Reads the freshly applied document even before React re-renders it; group execution and other
  // sequential flows must not act on a stale render snapshot between steps.
  const readDocument = useCallback(() => current.current, []);

  const hasUnknownTitle = useCallback(
    () =>
      pendingAttempt.current?.titleSequence !== undefined &&
      pendingAttempt.current.unconfirmed === true,
    [],
  );
  const clearPendingAttempt = useCallback((attempt: SaveAttempt) => {
    pendingAttempt.current = null;
    if (attempt.titleSequence !== undefined && mounted.current) setTitleUnconfirmed(false);
  }, []);

  const trackSaving = useCallback((active: boolean) => {
    savingTasks.current += active ? 1 : -1;
    if (mounted.current) setSaving(savingTasks.current > 0);
  }, []);

  const markConflict = useCallback(() => {
    conflictRef.current = true;
    if (mounted.current) {
      setConflict(true);
      setPersistFailed(false);
      setSaveError(t("saveConflict"));
    }
  }, [t]);

  const describeSaveFailure = useCallback(
    (error: unknown) =>
      error instanceof CanvasSaveTimeoutError
        ? { saveError: t("saveTimeout"), toast: t("saveTimeout") }
        : { saveError: t("saveFailed"), toast: t("persist.repeatedFailure") },
    [t],
  );

  const acknowledge = useCallback((attempt: SaveAttempt) => {
    confirmedDocument.current = attempt.snapshot;
    if (attempt.name !== undefined) confirmedTitle.current = attempt.name;
    revision.current = attempt.snapshot.revision;
    current.current = { ...current.current, revision: revision.current };
    if (!mounted.current) return;
    setDocument(current.current);
    if (attempt.name !== undefined && attempt.titleSequence === titleSaveSequence.current) {
      currentTitle.current = attempt.name;
      setTitle(attempt.name);
      setTitleSaveOutcome({
        sequence: attempt.titleSequence,
        value: attempt.name,
        saved: true,
        confirmedTitle: attempt.name,
      });
    }
  }, []);

  const recoverProjection = useCallback(
    async (attempt: SaveAttempt) => {
      const source = server.current;
      if (!source?.list || (!source.list.enabled && !source.list.runs.length)) return false;
      const remote = await source.read();
      if (!mounted.current || pausedRef.current || pendingAttempt.current !== attempt) return false;
      const local = current.current;
      const committed =
        remote.name === (attempt.name ?? confirmedTitle.current)
          ? rebaseFlowResults(attempt.snapshot, local, remote.document, remote.runs)
          : null;
      const merged =
        committed ??
        (remote.name === confirmedTitle.current
          ? rebaseFlowResults(confirmedDocument.current, local, remote.document, remote.runs)
          : null);
      if (!merged) return false;
      const settled = settleNodeFlowLayout(local, merged);
      onLayoutSettled.current?.(local, settled);
      clearPendingAttempt(attempt);
      current.current = settled;
      acknowledge(
        committed ? { ...attempt, snapshot: remote.document } : { snapshot: remote.document },
      );
      if (!equalNodeFlowSaveSnapshot(settled, remote.document)) queue.markDirty();
      return !committed && attempt.name !== undefined ? "retryTitle" : "saved";
    },
    [acknowledge, clearPendingAttempt, queue],
  );

  const remoteRevision = options.server?.list?.revision;
  const remoteUpdatedAt = options.server?.updatedAt;
  useEffect(() => {
    const source = server.current;
    if (
      !source?.list ||
      (!source.list.enabled && !source.list.runs.length) ||
      !remoteUpdatedAt ||
      saving ||
      titleSaving ||
      busy ||
      remoteRevision === undefined ||
      remoteRevision <= revision.current ||
      paused ||
      conflict
    )
      return;
    const idle = () =>
      mounted.current &&
      !pausedRef.current &&
      !conflictRef.current &&
      !uncommittedDraft.current &&
      !queue.isDirty() &&
      !pendingAttempt.current &&
      !busyRef.current &&
      !savingTasks.current &&
      !titleSaves.current.size;
    if (!idle()) return;
    let active = true;
    void source
      .read()
      .then((remote) => {
        if (!active || !idle() || remote.document.revision <= revision.current) return;
        const local = current.current;
        const merged = rebaseFlowResults(
          confirmedDocument.current,
          local,
          remote.document,
          remote.runs,
        );
        const next = merged
          ? settleNodeFlowLayout(local, merged)
          : openNodeFlowDocument(remote.document);
        if (merged) onLayoutSettled.current?.(local, next);
        else setHistoryEpoch((epoch) => epoch + 1);
        confirmedDocument.current = remote.document;
        revision.current = remote.document.revision;
        current.current = { ...next, viewport: local.viewport };
        if (merged && next !== merged) queue.markDirty();
        confirmedTitle.current = remote.name;
        currentTitle.current = remote.name;
        setDocument(current.current);
        setTitle(remote.name);
      })
      .catch(() => {
        if (active) setPollingError(t("pollFailed"));
      });
    return () => {
      active = false;
    };
  }, [remoteRevision, remoteUpdatedAt, paused, conflict, queue, t, saving, titleSaving, busy]);

  const confirm = useCallback(
    (attempt: SaveAttempt) =>
      confirmUpdate(
        {
          id: projectId,
          data: {
            canvasData: attempt.snapshot,
            ...(attempt.name !== undefined && { name: attempt.name }),
          },
        },
        (project) =>
          (attempt.name === undefined
            ? project.name === confirmedTitle.current
            : project.name === attempt.name) &&
          equalNodeFlowSaveSnapshot(project.canvasData, attempt.snapshot),
      ),
    [confirmUpdate, projectId],
  );

  const write = useCallback(
    async (attempt: SaveAttempt) => {
      if (pausedRef.current || !mounted.current) throw new Error(t("saveFailed"));
      pendingAttempt.current = attempt;
      try {
        await runWithSaveTimeout(
          updateProject({
            id: projectId,
            data: {
              canvasData: attempt.snapshot,
              ...(attempt.name !== undefined && { name: attempt.name }),
            },
          }),
          SAVE_TIMEOUT_MS,
        );
      } catch (error) {
        const isConflict = error instanceof ApiError && error.status === 409;
        if (!isConflict && attempt.titleSequence === undefined) throw error;
        // A failed GET stays unconfirmed. Only an authoritative mismatch establishes conflict.
        let matched: boolean;
        try {
          matched = await confirm(attempt);
          if (!matched && isConflict) {
            const recovered = await recoverProjection(attempt);
            if (recovered) return recovered;
          }
        } catch (readError) {
          if (attempt.titleSequence !== undefined) {
            attempt.unconfirmed = true;
            if (mounted.current) setTitleUnconfirmed(true);
          }
          throw readError;
        }
        if (!matched) {
          clearPendingAttempt(attempt);
          if (isConflict) markConflict();
          throw error;
        }
      }
      clearPendingAttempt(attempt);
      acknowledge(attempt);
    },
    [
      acknowledge,
      clearPendingAttempt,
      confirm,
      markConflict,
      projectId,
      t,
      updateProject,
      recoverProjection,
    ],
  );

  const settleTitleAttempt = useCallback(async () => {
    const attempt = pendingAttempt.current;
    if (attempt?.titleSequence === undefined) return;
    // Never automatically resend a failed rename. A later save first checks its uncertain outcome.
    if (await confirm(attempt)) acknowledge(attempt);
    clearPendingAttempt(attempt);
  }, [acknowledge, clearPendingAttempt, confirm]);

  const persist = useCallback(
    () =>
      queue.save(async () => {
        if (!mounted.current) throw new Error(t("saveFailed"));
        if (conflictRef.current) throw new Error(t("saveConflict"));
        await settleTitleAttempt();
        if (!queue.isDirty()) return;
        const pending = pendingAttempt.current;
        if (pending) await write(pending);
        if (
          current.current === confirmedDocument.current ||
          equalNodeFlowSaveSnapshot(current.current, confirmedDocument.current, true)
        )
          return;
        await write({
          snapshot: nodeFlowDocumentSchema.parse({
            ...current.current,
            revision: revision.current + 1,
          }),
        });
      }),
    [queue, settleTitleAttempt, t, write],
  );

  const getRetry = useCallback(() => {
    if (!retry.current) {
      retry.current = createNodeFlowSaveRetry({
        persist,
        isDirty: () => queue.isDirty() || hasUnknownTitle(),
        canRetry: () => !conflictRef.current,
        onSaving: trackSaving,
        onRecovered: () => {
          if (!mounted.current) return;
          setPersistFailed(false);
          setSaveError(null);
        },
        onFailed: (error) => {
          if (!mounted.current) return;
          if (conflictRef.current) {
            setPersistFailed(false);
            setSaveError(t("saveConflict"));
            return;
          }
          const failure = describeSaveFailure(error);
          setPersistFailed(true);
          setSaveError(failure.saveError);
          toast.error(failure.toast, {
            position: "bottom-center",
            className: "nf-persist-toast",
            closeButton: false,
            richColors: false,
            duration: 4000,
          });
        },
        schedule: (callback, delay) => setTimeout(callback, delay),
        cancel: (timer) => clearTimeout(timer),
      });
    }
    return retry.current;
  }, [describeSaveFailure, hasUnknownTitle, persist, queue, t, trackSaving]);

  const flush = useCallback(
    async (force: boolean) => {
      if (saveTimer.current !== null) clearTimeout(saveTimer.current);
      saveTimer.current = null;
      if (pausedRef.current || conflictRef.current || !mounted.current) return false;
      return getRetry().flush(force);
    },
    [getRetry],
  );
  const saveAutomatically = useCallback(() => flush(false), [flush]);
  const save = useCallback(async () => {
    // A required save is a barrier for current title jobs and the newest run identity/document.
    const titles = await Promise.all([...titleSaves.current]);
    if (titles.some((saved) => !saved)) return false;
    do {
      if (!(await flush(true))) return false;
    } while (queue.isDirty() || hasUnknownTitle());
    return true;
  }, [flush, hasUnknownTitle, queue]);

  const saveTitle = useCallback(
    async (titleAttempt: { sequence: number; value: string }) => {
      if (saveTimer.current !== null) clearTimeout(saveTimer.current);
      saveTimer.current = null;
      trackSaving(true);
      try {
        let active = retry.current?.active();
        if (
          !active &&
          pendingAttempt.current?.titleSequence === undefined &&
          pendingAttempt.current
        ) {
          // An explicit rename may leave cooldown, but cannot replace an unresolved canvas CAS.
          active = getRetry().flush(true);
        }
        if (active && !(await active)) throw new Error(t("saveFailed"));
        await queue.save(async () => {
          try {
            if (conflictRef.current || !mounted.current) throw new Error(t("saveConflict"));
            await settleTitleAttempt();
            const rename = () =>
              write({
                snapshot: nodeFlowDocumentSchema.parse({
                  ...current.current,
                  revision: revision.current + 1,
                }),
                name: titleAttempt.value,
                titleSequence: titleAttempt.sequence,
              });
            if ((await rename()) === "retryTitle" && (await rename()) === "retryTitle")
              throw new Error(t("saveFailed"));
          } catch (error) {
            // Restore before the queue starts another job, never over a newer rename.
            if (titleAttempt.sequence === titleSaveSequence.current) {
              currentTitle.current = confirmedTitle.current;
              if (mounted.current) setTitle(confirmedTitle.current);
            }
            throw error;
          }
        });
        return true;
      } catch (error) {
        if (mounted.current) {
          toast.error(
            conflictRef.current ? t("saveConflict") : describeSaveFailure(error).saveError,
          );
        }
        return false;
      } finally {
        trackSaving(false);
      }
    },
    [describeSaveFailure, getRetry, queue, settleTitleAttempt, t, trackSaving, write],
  );

  const suspendSave = conflict || paused;
  // biome-ignore lint/correctness/useExhaustiveDependencies: every document edit restarts the save debounce.
  useEffect(() => {
    if (!queue.isDirty() || suspendSave) return;
    const timer = setTimeout(() => {
      saveTimer.current = null;
      void saveAutomatically();
    }, 700);
    saveTimer.current = timer;
    return () => {
      clearTimeout(timer);
      if (saveTimer.current === timer) saveTimer.current = null;
    };
  }, [document, suspendSave, queue, saveAutomatically]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (
        queue.isDirty() ||
        hasUnknownTitle() ||
        titleSaves.current.size > 0 ||
        busyRef.current ||
        uncommittedDraft.current
      ) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnknownTitle, queue]);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname &&
      (queue.isDirty() ||
        hasUnknownTitle() ||
        titleSaves.current.size > 0 ||
        busyRef.current ||
        uncommittedDraft.current),
  );
  // Saving re-renders the editor. Only a new blocked navigation may start another departure.
  const saveOnDeparture = useEffectEvent(() => save());
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (busyRef.current || uncommittedDraft.current) {
      blocker.reset();
      return;
    }
    let active = true;
    void saveBeforeCanvasDeparture(
      () => saveOnDeparture(),
      () =>
        queue.isDirty() ||
        hasUnknownTitle() ||
        titleSaves.current.size > 0 ||
        busyRef.current ||
        uncommittedDraft.current,
      blocker.proceed,
      blocker.reset,
      () => active,
    );
    return () => {
      active = false;
    };
  }, [blocker, hasUnknownTitle, queue]);

  const setRun = useCallback(
    (run: NodeFlowRunRecord) => {
      change((value) => {
        if (!value.runs.some((item) => item.id === run.id)) return value;
        return { ...value, runs: value.runs.map((item) => (item.id === run.id ? run : item)) };
      });
    },
    [change],
  );

  const setSubmittingNode = useCallback((nodeId: string, active: boolean) => {
    if (active) submittingNodesRef.current.add(nodeId);
    else submittingNodesRef.current.delete(nodeId);
    busyRef.current = submittingNodesRef.current.size > 0 || cancellingRef.current > 0;
    if (mounted.current) setSubmittingNodeIds([...submittingNodesRef.current]);
  }, []);

  const enqueueAdmission = useCallback(<T>(work: () => Promise<T>): Promise<T> => {
    const next = admissionQueueRef.current.then(work, work);
    admissionQueueRef.current = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }, []);

  const run = useCallback(
    async (nodeId: string, approval: NodeFlowRunApproval = {}): Promise<NodeFlowRunOutcome> => {
      if (pausedRef.current) return { status: "blocked" };
      const check = () => {
        if (pausedRef.current || approval.signal?.aborted || !mounted.current) return "stopped";
        if (server.current?.owned.has(nodeId)) return "changed";
        return approval.check?.() ?? null;
      };
      if (conflictRef.current) {
        return { status: "blocked", error: t("saveConflict") };
      }
      if (submittingNodesRef.current.has(nodeId)) {
        return { status: "blocked", error: t("runBusy") };
      }
      setSubmittingNode(nodeId, true);
      let attempt: NodeFlowSubmission | null = null;
      let interrupted: ReturnType<typeof check> = null;
      let previousStatus: NodeFlowRunRecord["status"] | undefined;
      try {
        // Serialize only the pre-dispatch admission check + document persist barrier so
        // same-tick batch/concurrent calls on different nodes never collide on busyRef/save.
        const admission = await enqueueAdmission(
          async (): Promise<
            | { kind: "ready"; attempt: NodeFlowSubmission; recovering: boolean }
            | { kind: "blocked"; outcome: NodeFlowRunOutcome }
          > => {
            if (pausedRef.current || conflictRef.current || !mounted.current) {
              return { kind: "blocked", outcome: { status: "blocked", error: t("saveConflict") } };
            }
            const issue = check();
            if (issue) return { kind: "blocked", outcome: { status: "blocked", errorCode: issue } };
            const value = current.current;
            const previous = getNodeFlowRun(value, nodeId);
            previousStatus = previous?.status;
            if (previous?.status !== "unknown" && isNodeFlowRunActive(previous)) {
              return { kind: "blocked", outcome: { status: "blocked", error: t("runBusy") } };
            }
            // Only a confirmed retry of the same rejected run can reuse its key.
            const retryKey = approval.requoteRunId;
            if (
              retryKey &&
              (!approval.check ||
                previous?.id !== retryKey ||
                (previous.status !== "unknown" &&
                  (previous.status !== "failed" ||
                    previous.errorCode !== "QUOTE_CHANGED" ||
                    previous.taskId)))
            ) {
              return { kind: "blocked", outcome: { status: "blocked", errorCode: "changed" } };
            }
            let builtAttempt: NodeFlowSubmission;
            let graph = value;
            const build = (latest: NodeFlowDocument, id?: string) => {
              if (!approval.imageEdit) {
                const run = createNodeFlowSubmission(latest, nodeId, projectId, id);
                if (
                  run.request.kind === "image-edit" &&
                  run.request.operation === "angle" &&
                  approval.approvedMicroUsd !== undefined
                )
                  run.request.approvedMicroUsd = approval.approvedMicroUsd;
                return run;
              }
              const prepared = prepareNodeFlowImageEdit(
                latest,
                nodeId,
                projectId,
                approval.imageEdit,
                id,
              );
              graph = prepared.graph;
              return prepared.run;
            };
            try {
              const latest = current.current;
              const latestPrev = getNodeFlowRun(latest, nodeId);
              previousStatus = latestPrev?.status;
              builtAttempt =
                latestPrev?.status === "unknown"
                  ? { ...latestPrev, status: "submitting", error: null }
                  : build(latest, retryKey ?? approval.submissionId);
            } catch (error) {
              const message = error instanceof Error ? error.message : "runFailed";
              toast.error(t(message));
              return { kind: "blocked", outcome: { status: "failed", error: message } };
            }
            if (previousStatus !== "unknown") {
              if (!session?.user.id) {
                return { kind: "blocked", outcome: { status: "blocked", error: t("runFailed") } };
              }
              if (billingEnabled && (await promptFirstPurchase(session.user.id))) {
                return { kind: "blocked", outcome: { status: "blocked" } };
              }
              if (pausedRef.current || !mounted.current || conflictRef.current) {
                return {
                  kind: "blocked",
                  outcome: { status: "blocked", error: t("saveConflict") },
                };
              }
              const afterGate = check();
              if (afterGate)
                return { kind: "blocked", outcome: { status: "blocked", errorCode: afterGate } };
              try {
                const latest = current.current;
                const latestPrev = getNodeFlowRun(latest, nodeId);
                if (retryKey && latestPrev?.id !== retryKey) {
                  return { kind: "blocked", outcome: { status: "blocked", errorCode: "changed" } };
                }
                previousStatus = latestPrev?.status;
                builtAttempt =
                  latestPrev?.status === "unknown"
                    ? { ...latestPrev, status: "submitting", error: null }
                    : build(latest, builtAttempt.id);
              } catch (error) {
                const message = error instanceof Error ? error.message : "runFailed";
                toast.error(t(message));
                return { kind: "blocked", outcome: { status: "failed", error: message } };
              }
            }
            const edit = approval.imageEdit;
            change((doc) => {
              if (edit && "onInsert" in edit) {
                edit.onInsert(doc, graph);
                return beginNodeFlowRun(graph, builtAttempt);
              }
              return beginNodeFlowRun(doc, builtAttempt);
            });
            // Persist the frozen request and its key before any potentially paid submission.
            if (!(await save())) {
              // Keep unconfirmed/failed-to-save runs as "unknown" so retry keeps the sticky id.
              setRun({ ...builtAttempt, status: "unknown", error: t("saveFailed") });
              return {
                kind: "blocked",
                outcome: {
                  status: "failed",
                  runId: builtAttempt.id,
                  error: t("saveFailed"),
                },
              };
            }
            return {
              kind: "ready",
              attempt: builtAttempt,
              recovering: previousStatus === "unknown",
            };
          },
        );

        if (admission.kind === "blocked") {
          return admission.outcome;
        }

        attempt = admission.attempt;
        const beforePost = () => {
          interrupted = check();
          if (interrupted) throw new Error(interrupted);
        };
        beforePost();
        const { request, id } = attempt;
        const submit = (approvedMicroUsd: number) =>
          request.kind === "image-edit" || request.kind === "video-edit"
            ? submitNodeFlowImageEdit(request, id, { approvedMicroUsd, beforePost })
            : request.kind === "image"
              ? submitImageTask(request.input, id, { approvedMicroUsd, beforePost })
              : submitVideoTask(request.input, id, { approvedMicroUsd, beforePost });
        // A self-host request never authorizes a platform balance debit.
        const cap = billingEnabled
          ? request.kind === "image-edit" || request.kind === "video-edit"
            ? request.approvedMicroUsd
            : (approval.approvedMicroUsd ?? quoteNodeFlowRequest(request))
          : 0;
        const task = await submit(cap).catch(async (error: unknown) => {
          const price =
            error instanceof ApiError && error.code === "QUOTE_CHANGED"
              ? error.details?.microUsd
              : undefined;
          // Group approvals must go back through the full cost preflight.
          if (
            !billingEnabled ||
            approval.check ||
            typeof price !== "number" ||
            !Number.isSafeInteger(price) ||
            price < 0
          )
            throw error;
          beforePost();
          if (
            !(await confirmPrice({
              title: t("priceChanged", { cost: costLabel(price) }),
              description: t("priceDifference", { old: costLabel(cap), next: costLabel(price) }),
              confirmText: t("composer.run"),
            }))
          )
            throw error;
          beforePost();
          if ((request.kind === "image-edit" || request.kind === "video-edit") && attempt) {
            attempt = { ...attempt, request: { ...request, approvedMicroUsd: price } };
            setRun(attempt);
            if (!(await save())) throw new Error(t("saveFailed"));
            beforePost();
          }
          return submit(price);
        });
        change((doc) => applyTask(doc, attempt!.id, task));
        return {
          status: "submitted",
          runId: attempt.id,
          taskId: task.id,
          error: task.errorMessage ?? undefined,
          errorCode: task.errorCode ?? null,
        };
      } catch (error) {
        if (interrupted && attempt) {
          // No POST was accepted. An earlier unknown request must still keep its key.
          setRun(
            pausedRef.current || previousStatus === "unknown"
              ? { ...attempt, status: "unknown" }
              : compactNodeFlowRun({ ...attempt, status: "cancelled" }),
          );
          return { status: "blocked", runId: attempt.id, errorCode: interrupted };
        }
        if (
          billingEnabled &&
          error instanceof ApiError &&
          error.code === "QUOTE_CHANGED" &&
          attempt
        ) {
          const price = error.details?.microUsd;
          const alreadyExplained = typeof price !== "number" && isDesktopCloud();
          const message = alreadyExplained
            ? error.message
            : t("priceChanged", {
                cost:
                  typeof price === "number" ? costLabel(price) : t("groupExecution.unknownCost"),
              });
          setRun(
            failNodeFlowSubmission(
              { ...attempt, errorCode: error.code },
              true,
              previousStatus === "unknown",
              message,
            ),
          );
          if (!alreadyExplained) toast.error(message);
          return {
            status: "failed",
            runId: attempt.id,
            error: message,
            errorCode: error.code,
            quoteMicroUsd: typeof price === "number" ? price : undefined,
          };
        }
        const need = error instanceof ApiError ? getDesktopAiNeed(error.code) : null;
        const rejected =
          (need && need !== "cloudUnreachable") ||
          (error instanceof ApiError &&
            !!error.status &&
            error.status < 500 &&
            ![408, 409].includes(error.status));
        const message = error instanceof Error ? error.message.slice(0, 4000) : t("runFailed");
        if (attempt && getNodeFlowRun(current.current, nodeId)?.id === attempt.id) {
          const failed =
            error instanceof ApiError && getApiKeyNeed(error.code)
              ? { ...attempt, errorCode: error.code }
              : attempt;
          setRun(failNodeFlowSubmission(failed, rejected, previousStatus === "unknown", message));
          return { status: "failed", runId: attempt.id, error: message };
        }
        toast.error(message);
        return { status: "failed", runId: attempt?.id, error: message };
      } finally {
        setSubmittingNode(nodeId, false);
        if (mounted.current) {
          void saveAutomatically();
        }
      }
    },
    [
      applyTask,
      billingEnabled,
      change,
      confirmPrice,
      costLabel,
      enqueueAdmission,
      projectId,
      save,
      saveAutomatically,
      session?.user.id,
      setRun,
      setSubmittingNode,
      t,
    ],
  );

  const taskKey = document.runs
    .filter((run) => run.taskId && ["queued", "running"].includes(run.status))
    .map((run) => `${run.id}:${run.taskId}`)
    .join("|");
  useEffect(() => {
    if (!taskKey.replaceAll("|", "")) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;
    let queued = false;
    const targets = current.current.runs.flatMap((run) =>
      run.taskId && ["queued", "running"].includes(run.status)
        ? [{ runId: run.id, taskId: run.taskId }]
        : [],
    );
    const activeTaskIds = new Set(targets.map((target) => target.taskId));
    const poll = async () => {
      if (!active) return;
      if (inFlight) {
        queued = true;
        return;
      }
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      inFlight = true;
      try {
        const response = await quietApi.api["generation-tasks"].status.$post({
          json: { taskIds: targets.map((target) => target.taskId), includePayload: false },
        });
        const json = await response.json();
        if (!json.success) throw new Error(t("pollFailed"));
        if (!active) return;
        setPollingError(null);
        useInputUploads.getState().record(json.data.tasks);
        for (const target of targets) {
          const task = json.data.tasks.find((item) => item.id === target.taskId);
          if (!task) {
            setPollingError(t("pollFailed"));
            continue;
          }
          change((doc) => applyTask(doc, target.runId, task));
        }
      } catch {
        if (active) setPollingError(t("pollFailed"));
      } finally {
        inFlight = false;
        if (active) {
          if (queued) {
            queued = false;
            void poll();
          } else {
            const delay = isProjectRealtimeConnected(projectId) ? 15_000 : 4_000;
            timer = setTimeout(poll, delay);
          }
        }
      }
    };
    const unsubscribe = subscribeProjectRealtime(projectId, (event) => {
      if (event.kind === "generation_task" && activeTaskIds.has(event.taskId)) {
        void poll();
      }
    });
    void poll();
    return () => {
      active = false;
      unsubscribe();
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [taskKey, projectId, applyTask, change, t]);

  const cancel = useCallback(
    async (nodeId: string): Promise<NodeFlowCancelOutcome> => {
      const attempt = getNodeFlowRun(current.current, nodeId);
      if (
        pausedRef.current ||
        submittingNodesRef.current.has(nodeId) ||
        !attempt?.taskId ||
        conflictRef.current
      )
        return "unavailable";
      cancellingRef.current += 1;
      busyRef.current = submittingNodesRef.current.size > 0 || cancellingRef.current > 0;
      if (mounted.current) setCancellingTasks(cancellingRef.current);
      try {
        const response = await quietApi.api["generation-tasks"].cancel.$post({
          json: { taskIds: [attempt.taskId] },
        });
        const json = await response.json();
        if (!json.success) throw new Error(json.error.message);
        const tasks = json.data.tasks;
        const outcome = interpretNodeFlowCancelTasks(tasks, attempt.taskId);
        if (outcome === "cancelled") {
          const task = tasks.find((item) => item.id === attempt.taskId);
          // The server owns the terminal cancelled state and any refund: apply its task and
          // refresh the balance instead of predicting either one locally.
          if (task) change((doc) => applyTask(doc, attempt.id, task));
          void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
          refreshDesktopBalance();
        } else if (outcome === "requested") {
          const task = tasks.find((item) => item.id === attempt.taskId);
          // GN11: the server confirmed the request but the run is still in flight. Persist the
          // marker in the canvas document so a reload keeps showing "cancelling"; never predict a
          // terminal state or refund locally. A terminal update clears it in applyNodeFlowTask.
          change((doc) =>
            markNodeFlowRunCancelRequested(
              doc,
              attempt.id,
              task?.cancellationRequestedAt ?? new Date().toISOString(),
            ),
          );
          toast.info(t("cancelRequested"));
        } else {
          toast.info(t("cancelUnavailable"));
        }
        return outcome;
      } catch {
        toast.error(t("cancelFailed"));
        return "failed";
      } finally {
        cancellingRef.current = Math.max(0, cancellingRef.current - 1);
        busyRef.current = submittingNodesRef.current.size > 0 || cancellingRef.current > 0;
        if (mounted.current) setCancellingTasks(cancellingRef.current);
      }
    },
    [applyTask, change, queryClient, t],
  );

  const edit = useCallback(
    (update: (value: NodeFlowDocument) => NodeFlowDocument) => {
      if (pausedRef.current || conflictRef.current) return;
      try {
        change((doc) => editIdleNodeFlow(doc, update));
      } catch (error) {
        const message =
          error instanceof Error &&
          ["clipboardMissingReferences", "resultReferencesUnavailable"].includes(error.message)
            ? error.message
            : "flowLimitReached";
        toast.error(t(message));
      }
    },
    [change, t],
  );
  return {
    document,
    historyEpoch,
    onLayoutSettled,
    readDocument,
    onUncommittedDraftChange: useCallback((dirty: boolean) => {
      uncommittedDraft.current = dirty;
    }, []),
    title,
    updateTitle: (value: string) => {
      if (pausedRef.current || conflictRef.current) return false;
      if (!value || value !== value.trim() || value.length > 100) return false;
      if (value === currentTitle.current) return true;
      currentTitle.current = value;
      setTitle(currentTitle.current);
      const sequence = ++titleSaveSequence.current;
      setTitleSaving(true);
      const pending = saveTitle({ sequence, value });
      titleSaves.current.add(pending);
      void pending
        .then((saved) => {
          if (!mounted.current || sequence !== titleSaveSequence.current) return;
          if (!saved) {
            currentTitle.current = confirmedTitle.current;
            setTitle(confirmedTitle.current);
          }
          setTitleSaveOutcome({ sequence, value, saved, confirmedTitle: confirmedTitle.current });
        })
        .finally(() => {
          titleSaves.current.delete(pending);
          if (mounted.current && sequence === titleSaveSequence.current) setTitleSaving(false);
          if (queue.isDirty() && mounted.current) void saveAutomatically();
        });
      return true;
    },
    change,
    updateViewport,
    hydrateClipDuration,
    edit,
    save,
    saving,
    titleSaving,
    titleSaveOutcome,
    dirty: queue.isDirty() || titleSaves.current.size > 0 || titleUnconfirmed,
    persistFailed: !conflict && (persistFailed || titleUnconfirmed),
    retryPersist: save,
    saveError,
    conflict,
    busy,
    submittingNodeIds,
    pollingError,
    run,
    cancel,
  };
}
