import type { TLScriptShape } from "@/lib/shapes/script/script-types";
import { EditorContent } from "@tiptap/react";
import { ScrollText } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import { stopEventPropagation, useEditor, useValue } from "tldraw";
import { scriptEditorMap } from "./script-editor/script-editor-store";
import "./script-editor/script-editor.css";
import { useScriptEditor } from "./script-editor/use-script-editor";
import { ShapeContainer } from "./shape-container";

interface ScriptShapeComponentProps {
  shape: TLScriptShape;
}

export function ScriptShapeComponent({ shape }: ScriptShapeComponentProps) {
  const tldrawEditor = useEditor();
  const { w, h, title, content } = shape.props;

  const isSelected = useValue(
    "isSelected",
    () => tldrawEditor.getSelectedShapeIds().includes(shape.id),
    [tldrawEditor, shape.id],
  );

  const contentRef = useRef<HTMLDivElement>(null);

  // Intercept wheel events: prevent browser pinch-to-zoom, swipe-back
  // navigation, and stop tldraw from zooming/panning when scrolling
  // inside the script.
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      // Prevent browser zoom (pinch) and swipe-back navigation (horizontal scroll)
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > 0) e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  const handleContentUpdate = useCallback(
    (markdown: string) => {
      tldrawEditor.updateShape<TLScriptShape>({
        id: shape.id,
        type: shape.type,
        props: { content: markdown },
      });
    },
    [tldrawEditor, shape.id, shape.type],
  );

  const tiptapEditor = useScriptEditor({
    content,
    editable: isSelected,
    onUpdate: handleContentUpdate,
  });

  // Register/unregister tiptap editor in global map for toolbar access
  useEffect(() => {
    if (tiptapEditor) {
      scriptEditorMap.set(shape.id, tiptapEditor);
    }
    return () => {
      scriptEditorMap.delete(shape.id);
    };
  }, [tiptapEditor, shape.id]);

  // Blur tiptap when deselected
  useEffect(() => {
    if (!isSelected && tiptapEditor?.isFocused) {
      tiptapEditor.commands.blur();
    }
  }, [isSelected, tiptapEditor]);

  return (
    <ShapeContainer
      shapeId={shape.id}
      shapeType={shape.type}
      icon={<ScrollText className="h-3.5 w-3.5 text-foreground" />}
      title={title}
      titlePlaceholder="未命名脚本"
      width={w}
      height={h}
      className="bg-white"
    >
      <div
        ref={contentRef}
        className="script-editor flex-1 overflow-y-auto px-3 py-2"
        style={{ overscrollBehavior: "contain" }}
        onPointerDown={isSelected ? stopEventPropagation : undefined}
        onKeyDown={isSelected ? (e) => e.stopPropagation() : undefined}
      >
        <EditorContent editor={tiptapEditor} />
      </div>
    </ShapeContainer>
  );
}
