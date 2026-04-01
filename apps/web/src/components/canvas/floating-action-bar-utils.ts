import type { SelectionState } from "@/hooks/use-selection-state";
import type { EditMode } from "@/stores/use-ai-store";
import type { TFunction } from "i18next";

export function getSelectedImageIds(selection: SelectionState): string[] {
  if (selection.type === "single-image") return [selection.shapeId];
  if (selection.type === "single-placeholder") return [selection.shapeId];
  if (selection.type === "multi-image") return selection.images.map((img) => img.id);
  return [];
}

export function getSelectedImageUrls(selection: SelectionState): string[] {
  if (selection.type === "single-image") return [selection.image.src];
  if (selection.type === "multi-image") return selection.images.map((img) => img.src);
  return [];
}

export function getFloatingActionBarPlaceholder(
  selection: SelectionState,
  editMode: EditMode,
  isVideo: boolean,
  t: TFunction<"canvas">,
) {
  if (editMode === "inpaint") return t("actionBar.placeholderInpaint");
  if (isVideo) {
    return selection.type === "single-image"
      ? t("actionBar.placeholderVideoFromImage")
      : t("actionBar.placeholderVideo");
  }

  return selection.type === "single-placeholder"
    ? t("actionBar.placeholderImage")
    : t("actionBar.placeholderVariation");
}

export function getFloatingActionBarContextLabel(
  selection: SelectionState,
  editMode: EditMode,
  t: TFunction<"canvas">,
) {
  const referenceCount =
    selection.type === "single-image" ? 1 : selection.type === "multi-image" ? selection.count : 0;

  if (editMode === "inpaint") {
    return t("actionBar.contextInpaint");
  }

  if (selection.type === "single-image" || selection.type === "multi-image") {
    return t("actionBar.contextReferenceEdit", { count: referenceCount });
  }

  return selection.type === "single-placeholder"
    ? t("actionBar.contextContinueDraft")
    : t("actionBar.contextStartGenerate");
}
