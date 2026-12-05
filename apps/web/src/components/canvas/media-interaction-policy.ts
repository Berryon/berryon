export function getMediaControlsLayout({
  visibleWidth,
  visibleHeight,
  coarsePointer,
}: {
  visibleWidth: number;
  visibleHeight: number;
  coarsePointer: boolean;
}): "full" | "compact" | "toolbar" {
  const target = coarsePointer ? 44 : 32;
  if (visibleWidth < target * 2 + 16 || visibleHeight < target + 16) return "toolbar";
  return visibleWidth >= 320 && visibleHeight >= 160 ? "full" : "compact";
}

export function canOpenMediaPreview({
  pointerType,
  interactiveTarget,
  editing,
  enteringGroup,
  ready,
}: {
  pointerType: string;
  interactiveTarget: boolean;
  editing: boolean;
  enteringGroup: boolean;
  ready: boolean;
}) {
  return ready && pointerType !== "touch" && !interactiveTarget && !editing && !enteringGroup;
}

export function usesNativeImageEditing(meta: Record<string, unknown>) {
  return meta.source === "decomposed-layer" || !!meta.imageStyle;
}
