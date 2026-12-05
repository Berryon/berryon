import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SelectionState } from "@/hooks/use-selection-state";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import {
  type CanvasRemixDraft,
  getCanvasRemixCandidate,
  resolveCanvasRemixDraft,
} from "./canvas-remix";

export type CanvasRemixStatus = "idle" | "checking" | "eligible" | "ineligible" | "active";

interface CanvasRemixState {
  candidateKey: string;
  status: CanvasRemixStatus;
  draft: CanvasRemixDraft | null;
  focusRequestKey: number;
}

export interface CanvasRemixSession {
  status: CanvasRemixStatus;
  draft: CanvasRemixDraft | null;
  focusRequestKey: number;
  activate: () => void;
  exit: () => void;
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
    setState((current) => {
      if (current.candidateKey !== candidateKey || current.status !== "active") return current;
      return { ...current, status: "eligible" };
    });
  }, [candidateKey]);

  if (state.candidateKey !== candidateKey) {
    return {
      status: candidate ? "checking" : "idle",
      draft: null,
      focusRequestKey: 0,
      activate,
      exit,
    };
  }

  return {
    status: state.status,
    draft: state.draft,
    focusRequestKey: state.focusRequestKey,
    activate,
    exit,
  };
}
