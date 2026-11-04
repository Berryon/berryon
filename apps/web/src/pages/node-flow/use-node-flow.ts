import {
  type NodeFlowDocument,
  type NodeFlowRunRecord,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useBlocker } from "react-router";
import { toast } from "sonner";
import type { WorkbenchTitleSaveOutcome } from "@/components/node-flow/workbench-title-draft";
import { useUpdateProject } from "@/hooks/use-projects";
import { ApiError, quietApi } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { createCanvasSaveQueue, saveBeforeCanvasDeparture } from "@/lib/canvas-save-queue";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { submitImageTask, submitVideoTask } from "@/lib/generation-task-submissions";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  createNodeFlowRun,
  editIdleNodeFlow,
  failNodeFlowSubmission,
  getNodeFlowRun,
  isNodeFlowRunActive,
  restoreNodeFlowDocument,
} from "@/lib/node-flow";
import { readNodeFlowBatchResultMode } from "@/lib/node-flow-batch-result-preferences";
import { interpretNodeFlowCancelTasks, type NodeFlowCancelOutcome } from "@/lib/node-flow-cancel";
import { markNodeFlowRunCancelRequested } from "@/lib/node-flow-run-lifecycle";
import { createNodeFlowSaveRetry, equalNodeFlowSaveSnapshot } from "@/lib/node-flow-save-retry";
import { CanvasSaveTimeoutError, runWithSaveTimeout } from "@/lib/save-timeout";

export function useNodeFlow(projectId: string, initial: NodeFlowDocument, initialTitle: string) {
  const { t } = useTranslation("nodeFlow");
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  // A PATCH that never settles is an unconfirmed save, not a confirmed one: time it out so
  // the existing retry/persistFailed path runs instead of leaving saving stuck forever.
  const SAVE_TIMEOUT_MS = 20_000;
  const [document, setDocument] = useState(() => restoreNodeFlowDocument(initial));
  const [title, setTitle] = useState(initialTitle);
  const currentTitle = useRef(initialTitle);
  const confirmedTitle = useRef(initialTitle);
  const current = useRef(document);
  const revision = useRef(initial.revision);
  const confirmedDocument = useRef(initial);
  type SaveAttempt = {
    snapshot: NodeFlowDocument;
    name: string;
    titleSequence?: number;
    unconfirmed?: boolean;
  };
  const pendingAttempt = useRef<SaveAttempt | null>(null);
  const titleSaves = useRef(new Set<Promise<boolean>>());
  const retry = useRef<ReturnType<typeof createNodeFlowSaveRetry> | null>(null);
  const savingTasks = useRef(0);
  const [queue] = useState(() => {
    const value = createCanvasSaveQueue();
    if (document !== initial) value.markDirty();
    return value;
  });
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saving, setSaving] = useState(false);
  const [persistFailed, setPersistFailed] = useState(false);
  const [titleUnconfirmed, setTitleUnconfirmed] = useState(false);
  const [titleSaving, setTitleSaving] = useState(false);
  const titleSaveSequence = useRef(0);
  const [titleSaveOutcome, setTitleSaveOutcome] = useState<WorkbenchTitleSaveOutcome | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const conflictRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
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
    confirmedTitle.current = attempt.name;
    revision.current = attempt.snapshot.revision;
    current.current = { ...current.current, revision: revision.current };
    if (!mounted.current) return;
    setDocument(current.current);
    if (attempt.titleSequence === titleSaveSequence.current) {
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

  const confirm = useCallback(
    (attempt: SaveAttempt) =>
      confirmUpdate(
        { id: projectId, data: { canvasData: attempt.snapshot, name: attempt.name } },
        (project) =>
          project.name === attempt.name &&
          equalNodeFlowSaveSnapshot(project.canvasData, attempt.snapshot),
      ),
    [confirmUpdate, projectId],
  );

  const write = useCallback(
    async (attempt: SaveAttempt) => {
      pendingAttempt.current = attempt;
      try {
        await runWithSaveTimeout(
          updateProject({
            id: projectId,
            data: { canvasData: attempt.snapshot, name: attempt.name },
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
    [acknowledge, clearPendingAttempt, confirm, markConflict, projectId, updateProject],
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
        if (equalNodeFlowSaveSnapshot(current.current, confirmedDocument.current, true)) return;
        await write({
          snapshot: nodeFlowDocumentSchema.parse({
            ...current.current,
            revision: revision.current + 1,
          }),
          name: confirmedTitle.current,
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
      if (conflictRef.current || !mounted.current) return false;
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
            await write({
              snapshot: nodeFlowDocumentSchema.parse({
                ...current.current,
                revision: revision.current + 1,
              }),
              name: titleAttempt.value,
              titleSequence: titleAttempt.sequence,
            });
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

  // biome-ignore lint/correctness/useExhaustiveDependencies: every document edit restarts the save debounce.
  useEffect(() => {
    if (!queue.isDirty() || conflict) return;
    const timer = setTimeout(() => {
      saveTimer.current = null;
      void saveAutomatically();
    }, 700);
    saveTimer.current = timer;
    return () => {
      clearTimeout(timer);
      if (saveTimer.current === timer) saveTimer.current = null;
    };
  }, [document, conflict, queue, saveAutomatically]);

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
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (busyRef.current || uncommittedDraft.current) {
      blocker.reset();
      return;
    }
    let active = true;
    void saveBeforeCanvasDeparture(
      save,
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
  }, [blocker, hasUnknownTitle, queue, save]);

  const setRun = useCallback(
    (run: NodeFlowRunRecord) => {
      change((value) => {
        if (!value.runs.some((item) => item.id === run.id)) return value;
        return { ...value, runs: value.runs.map((item) => (item.id === run.id ? run : item)) };
      });
    },
    [change],
  );

  const run = useCallback(
    async (nodeId: string) => {
      if (busyRef.current || conflictRef.current) return;
      const value = current.current;
      // F3: different nodes generate concurrently. Only this node's own active run blocks a
      // duplicate submission; the status poller below tracks every active run's task at once.
      const previous = getNodeFlowRun(value, nodeId);
      if (previous?.status !== "unknown" && isNodeFlowRunActive(previous)) return;
      let attempt: NodeFlowRunRecord;
      try {
        attempt =
          previous?.status === "unknown"
            ? { ...previous, status: "submitting", error: null }
            : createNodeFlowRun(value, nodeId, projectId);
      } catch (error) {
        toast.error(t(error instanceof Error ? error.message : "runFailed"));
        return;
      }
      busyRef.current = true;
      setBusy(true);
      try {
        if (previous?.status !== "unknown") {
          if (!session?.user.id || (await promptFirstPurchase(session.user.id))) return;
        }
        if (!mounted.current) return;
        change((doc) => beginNodeFlowRun(doc, attempt));
        // Persist the frozen request and its key before any potentially paid submission.
        if (!(await save())) {
          setRun({ ...attempt, status: "unknown" });
          return;
        }
        if (!mounted.current) return;
        const task =
          attempt.request.kind === "image"
            ? await submitImageTask(attempt.request.input, attempt.id)
            : await submitVideoTask(attempt.request.input, attempt.id);
        change((doc) =>
          applyNodeFlowTask(doc, attempt.id, task, {
            batchResultMode: readNodeFlowBatchResultMode(),
          }),
        );
      } catch (error) {
        const rejected =
          error instanceof ApiError &&
          !!error.status &&
          error.status < 500 &&
          ![408, 409].includes(error.status);
        const message = error instanceof Error ? error.message.slice(0, 4000) : t("runFailed");
        if (getNodeFlowRun(current.current, nodeId)?.id === attempt.id) {
          setRun(
            failNodeFlowSubmission(attempt, rejected, previous?.status === "unknown", message),
          );
        } else toast.error(message);
      } finally {
        busyRef.current = false;
        if (mounted.current) {
          setBusy(false);
          void saveAutomatically();
        }
      }
    },
    [change, projectId, save, saveAutomatically, session?.user.id, setRun, t],
  );

  const taskKey = document.runs
    .filter((run) => run.taskId && ["queued", "running"].includes(run.status))
    .map((run) => `${run.id}:${run.taskId}`)
    .join("|");
  useEffect(() => {
    if (!taskKey.replaceAll("|", "")) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const targets = current.current.runs.flatMap((run) =>
      run.taskId && ["queued", "running"].includes(run.status)
        ? [{ runId: run.id, taskId: run.taskId }]
        : [],
    );
    const poll = async () => {
      try {
        const response = await quietApi.api["generation-tasks"].status.$post({
          json: { taskIds: targets.map((target) => target.taskId), includePayload: false },
        });
        const json = await response.json();
        if (!json.success) throw new Error(t("pollFailed"));
        if (!active) return;
        setPollingError(null);
        for (const target of targets) {
          const task = json.data.tasks.find((item) => item.id === target.taskId);
          if (!task) {
            setPollingError(t("pollFailed"));
            continue;
          }
          change((doc) =>
            applyNodeFlowTask(doc, target.runId, task, {
              batchResultMode: readNodeFlowBatchResultMode(),
            }),
          );
        }
      } catch {
        if (active) setPollingError(t("pollFailed"));
      } finally {
        if (active) timer = setTimeout(poll, 4000);
      }
    };
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [taskKey, change, t]);

  const cancel = useCallback(
    async (nodeId: string): Promise<NodeFlowCancelOutcome> => {
      const attempt = getNodeFlowRun(current.current, nodeId);
      if (busyRef.current || !attempt?.taskId || conflictRef.current) return "unavailable";
      busyRef.current = true;
      setBusy(true);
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
          if (task)
            change((doc) =>
              applyNodeFlowTask(doc, attempt.id, task, {
                batchResultMode: readNodeFlowBatchResultMode(),
              }),
            );
          void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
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
        busyRef.current = false;
        if (mounted.current) setBusy(false);
      }
    },
    [change, queryClient, t],
  );

  const edit = useCallback(
    (update: (value: NodeFlowDocument) => NodeFlowDocument) => {
      if (busyRef.current) return;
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
    readDocument,
    onUncommittedDraftChange: useCallback((dirty: boolean) => {
      uncommittedDraft.current = dirty;
    }, []),
    title,
    updateTitle: (value: string) => {
      if (conflictRef.current || busyRef.current) return false;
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
    pollingError,
    run,
    cancel,
  };
}
