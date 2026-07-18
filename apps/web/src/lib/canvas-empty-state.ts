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
