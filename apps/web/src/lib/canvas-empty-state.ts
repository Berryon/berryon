interface CanvasEmptyStateVisibility {
  shapeCount: number;
  hydrated: boolean;
  suppressed: boolean;
}

export function shouldShowCanvasEmptyState({
  shapeCount,
  hydrated,
  suppressed,
}: CanvasEmptyStateVisibility) {
  return hydrated && !suppressed && shapeCount === 0;
}
