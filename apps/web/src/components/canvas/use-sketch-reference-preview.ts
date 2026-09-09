import { useEffect, useState } from "react";
import { useValue } from "tldraw";
import { isSketchBoard, renderSketchBoard } from "@/lib/sketch-board";
import { useAgentStore } from "@/stores/use-agent-store";
import { getSketchReferenceShapeId } from "./sketch-composer-references";

export function useSketchReferencePreview(id: string) {
  const editor = useAgentStore((state) => state.editorRef);
  const shapeId = getSketchReferenceShapeId(id);
  const records = useValue("sketch reference contents", () => {
    if (!editor || !shapeId) return null;
    return [...editor.getShapeAndDescendantIds([shapeId])].map((id) => editor.getShape(id));
  }, [editor, shapeId]);
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!editor || !records || !isSketchBoard(records[0])) return;
    const board = records[0];
    setPreview("");
    let cancelled = false;
    let url = "";
    const timer = setTimeout(() => {
      void renderSketchBoard(editor, board)
        .then((file) => {
          if (cancelled) return;
          url = URL.createObjectURL(file);
          setPreview(url);
        })
        .catch(() => {
          if (!cancelled) setPreview("");
        });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [editor, records]);
  return preview;
}
