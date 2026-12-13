import type { Editor } from "tldraw";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";

/** Marking owns canvas clicks only while the editor is in select mode. */
export function toggleCanvasCommentTool(editor: Editor) {
  const rail = useCanvasRailStore.getState();
  const next = !rail.commentToolActive;
  if (next) {
    editor.setCurrentTool("select");
    editor.selectNone();
  }
  rail.setCommentToolActive(next);
}
