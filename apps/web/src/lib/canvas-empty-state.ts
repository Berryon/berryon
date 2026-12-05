import type { AgentState } from "@/stores/agent-store-types";

interface CanvasEmptyStateVisibility {
  shapeCount: number;
  hydrated: boolean;
  suppressed: boolean;
}

interface CanvasImportSuppression {
  shouldLoadRemoteImport: boolean;
  remoteImportPending: boolean;
}

interface CurrentPageShapeIdSource {
  getCurrentPageShapeIds: () => ReadonlySet<unknown>;
}

export function shouldShowCanvasEmptyState({
  shapeCount,
  hydrated,
  suppressed,
}: CanvasEmptyStateVisibility) {
  return hydrated && !suppressed && shapeCount === 0;
}

export function shouldSuppressCanvasEmptyStateForImport({
  shouldLoadRemoteImport,
  remoteImportPending,
}: CanvasImportSuppression) {
  return shouldLoadRemoteImport && remoteImportPending;
}

export function getCurrentPageShapeCount(source: CurrentPageShapeIdSource) {
  return source.getCurrentPageShapeIds().size;
}

// Panel visibility is not engagement: the panel opens automatically on an empty canvas.
export function hasCanvasAgentActivity(
  projectId: string,
  state: Pick<
    AgentState,
    "activeProjectId" | "composerDraft" | "chatHistory" | "isWorking" | "activeRunId"
  >,
) {
  return (
    state.activeProjectId === projectId &&
    (state.composerDraft.trim().length > 0 ||
      state.chatHistory.length > 0 ||
      state.isWorking ||
      state.activeRunId !== null)
  );
}
