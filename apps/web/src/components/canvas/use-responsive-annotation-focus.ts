import { useEffect } from "react";
import type { Editor, TLShapeId } from "tldraw";
import { focusAnnotationShape } from "./annotation-edit-overlay-layout";

export function useResponsiveAnnotationFocus(editor: Editor, shapeId: TLShapeId) {
  useEffect(() => {
    const container = editor.getContainer();
    let animationFrame = 0;
    const refocus = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(() => {
        focusAnnotationShape(editor, shapeId);
      });
    };
    const resizeObserver = new ResizeObserver(refocus);
    resizeObserver.observe(container);
    return () => {
      window.cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
    };
  }, [editor, shapeId]);
}
