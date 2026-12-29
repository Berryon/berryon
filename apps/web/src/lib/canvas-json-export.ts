import type { Editor } from "tldraw";
import { triggerBlobDownload } from "./download-utils";

export type CanvasJsonExportResult = "success" | "unavailable" | "failed";

export const CANVAS_JSON_EXPORT_MESSAGES = {
  success: "canvas:shortcutsMenus.exportCanvasJsonSuccess",
  unavailable: "canvas:shortcutsMenus.exportCanvasJsonUnavailable",
  failed: "canvas:shortcutsMenus.exportCanvasJsonFailed",
} as const satisfies Record<CanvasJsonExportResult, string>;

export function exportCanvasJson(
  editor: Pick<Editor, "getSnapshot"> | null,
  projectId: string,
  download = triggerBlobDownload,
): CanvasJsonExportResult {
  if (!editor) return "unavailable";
  try {
    download(
      new Blob([JSON.stringify(editor.getSnapshot(), null, 2)], { type: "application/json" }),
      `${projectId}.berryon.json`,
    );
    return "success";
  } catch {
    return "failed";
  }
}
