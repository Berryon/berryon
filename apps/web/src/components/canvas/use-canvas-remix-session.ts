import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SelectionState } from "@/hooks/use-selection-state";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import {
  type CanvasQuickEditMode,
  type CanvasRemixDraft,
  getCanvasRemixCandidate,
  isCanvasQuickEditEligible,
  resolveCanvasRemixDraft,
} from "./canvas-remix";

export type CanvasRemixStatus = "idle" | "checking" | "eligible" | "ineligible" | "active";

interface CanvasRemixState {
  candidateKey: string;
  status: CanvasRemixStatus;
  draft: CanvasRemixDraft | null;
  focusRequestKey: number;
}

interface CanvasQuickEditState {
  selectionKey: string;
  mode: CanvasQuickEditMode;
  requestKey: number;
}

export interface CanvasRemixSession {
  status: CanvasRemixStatus;
  draft: CanvasRemixDraft | null;
  focusRequestKey: number;
  activate: () => void;
  exit: () => void;
  /** Universal Quick edit (`image`) / Motion (`video`) for the selected image; null when closed. */
  quickEditMode: CanvasQuickEditMode | null;
  /** Bumps on every activation so the bar can re-hydrate and refocus. */
  quickEditRequestKey: number;
  activateQuickEdit: (mode?: CanvasQuickEditMode) => void;
}

const EMPTY_STATE: CanvasRemixState = {
  candidateKey: "",
  status: "idle",
  draft: null,
  focusRequestKey: 0,
};

export function useCanvasRemixSession(
  selection: SelectionState,
  selectionKey: string,
): CanvasRemixSession {
  const refreshTasks = useGenerationTaskStore((state) => state.refreshTasks);
  const requestTokenRef = useRef(0);
  const [state, setState] = useState<CanvasRemixState>(EMPTY_STATE);
  const [quickEdit, setQuickEdit] = useState<CanvasQuickEditState | null>(null);
  const quickEditEligible = isCanvasQuickEditEligible(selection);
  const nextCandidate = getCanvasRemixCandidate(selection);
  const candidateTaskId = nextCandidate?.taskId ?? "";
  const candidateShapeId = nextCandidate?.sourceShapeId ?? "";
  const candidate = useMemo(
    () =>
      candidateTaskId && candidateShapeId
        ? { taskId: candidateTaskId, sourceShapeId: candidateShapeId }
        : null,
    [candidateShapeId, candidateTaskId],
  );
  const candidateKey = candidate ? `${selectionKey}:${candidate.taskId}` : "";

  useEffect(() => {
    const requestToken = ++requestTokenRef.current;
    if (!candidate) {
      setState(EMPTY_STATE);
      return;
    }

    setState({ candidateKey, status: "checking", draft: null, focusRequestKey: 0 });
    void resolveCanvasRemixDraft(candidate, {
      getTask: (taskId) => useGenerationTaskStore.getState().tasks.get(taskId),
      refreshTasks,
      isCurrent: () => requestTokenRef.current === requestToken,
    }).then((resolution) => {
      if (resolution.status === "stale") return;
      if (resolution.status === "ineligible") {
        setState({ candidateKey, status: "ineligible", draft: null, focusRequestKey: 0 });
        return;
      }
      setState({
        candidateKey,
        status: "eligible",
        draft: resolution.draft,
        focusRequestKey: 0,
      });
    });

    return () => {
      if (requestTokenRef.current === requestToken) requestTokenRef.current += 1;
    };
  }, [candidate, candidateKey, refreshTasks]);

  // Quick edit belongs to one selection; drop it as soon as the selection moves on.
  useEffect(() => {
    setQuickEdit((current) => (current && current.selectionKey !== selectionKey ? null : current));
  }, [selectionKey]);

  const activateQuickEdit = useCallback(
    (mode: CanvasQuickEditMode = "image") => {
      if (!quickEditEligible) return;
      setQuickEdit((current) => ({
        selectionKey,
        mode,
        requestKey: (current?.selectionKey === selectionKey ? current.requestKey : 0) + 1,
      }));
    },
    [quickEditEligible, selectionKey],
  );

  const activate = useCallback(() => {
    setState((current) => {
      if (current.candidateKey !== candidateKey || !current.draft) return current;
      if (current.status !== "eligible" && current.status !== "active") return current;
      return {
        ...current,
        status: "active",
        focusRequestKey: current.focusRequestKey + 1,
      };
    });
  }, [candidateKey]);

  const exit = useCallback(() => {
    setQuickEdit((current) => (current?.selectionKey === selectionKey ? null : current));
    setState((current) => {
      if (current.candidateKey !== candidateKey || current.status !== "active") return current;
      return { ...current, status: "eligible" };
    });
  }, [candidateKey, selectionKey]);

  const activeQuickEdit =
    quickEdit && quickEdit.selectionKey === selectionKey && quickEditEligible ? quickEdit : null;
  const quickEditFields = {
    quickEditMode: activeQuickEdit?.mode ?? null,
    quickEditRequestKey: activeQuickEdit?.requestKey ?? 0,
    activateQuickEdit,
  };

  if (state.candidateKey !== candidateKey) {
    return {
      status: candidate ? "checking" : "idle",
      draft: null,
      focusRequestKey: 0,
      activate,
      exit,
      ...quickEditFields,
    };
  }

  return {
    status: state.status,
    draft: state.draft,
    focusRequestKey: state.focusRequestKey,
    activate,
    exit,
    ...quickEditFields,
  };
}
