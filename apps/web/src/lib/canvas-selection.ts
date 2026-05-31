import type { Editor } from "tldraw";

type SelectionEditor = Pick<Editor, "getSelectedShapeIds" | "selectNone">;
type SelectOneEditor = Pick<Editor, "getSelectedShapeIds" | "select" | "selectNone">;

export function clearCanvasSelection(editor: SelectionEditor | null | undefined): boolean {
  if (!editor) return false;
  if (editor.getSelectedShapeIds().length === 0) return false;
  editor.selectNone();
  return true;
}

export function removeShapeFromCanvasSelection(
  editor: SelectOneEditor | null | undefined,
  shapeId: string,
): boolean {
  if (!editor) return false;
  const selectedIds = editor.getSelectedShapeIds();
  const remainingIds = selectedIds.filter((id) => String(id) !== shapeId);
  if (remainingIds.length === selectedIds.length) return false;
  if (remainingIds.length === 0) {
    editor.selectNone();
    return true;
  }
  editor.select(...remainingIds);
  return true;
}
