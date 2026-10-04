import { EditorContent } from "@tiptap/react";
import { useCallback, useEffect, useRef } from "react";
import { useEditor, useReadonly, useValue } from "tldraw";
import { handleEmbeddedCanvasWheel } from "@/lib/canvas-embedded-wheel";
import { requestCanvasSave } from "@/lib/canvas-events";
import { STICKY_NOTE_COLORS } from "@/lib/shapes/sticky-note/sticky-note-colors";
import type { TLStickyNoteShape } from "@/lib/shapes/sticky-note/sticky-note-types";
import { InteractiveZone } from "../shape-container";
import { stickyNoteEditorMap } from "./sticky-note-editor-store";
import { useStickyNoteEditor } from "./use-sticky-note-editor";

interface StickyNoteShapeComponentProps {
  shape: TLStickyNoteShape;
}

export function StickyNoteShapeComponent({ shape }: StickyNoteShapeComponentProps) {
  const tldrawEditor = useEditor();
  const isReadonly = useReadonly();
  const { w, h, color, content, fontSize } = shape.props;
  const colorDef = STICKY_NOTE_COLORS[color] ?? STICKY_NOTE_COLORS.yellow;
  const contentRef = useRef<HTMLDivElement>(null);

  const isEditing = useValue("isEditing", () => tldrawEditor.getEditingShapeId() === shape.id, [
    tldrawEditor,
    shape.id,
  ]);

  const handleContentUpdate = useCallback(
    (markdown: string) => {
      if (isReadonly) return;
      tldrawEditor.updateShape<TLStickyNoteShape>({
        id: shape.id,
        type: shape.type,
        props: { content: markdown },
      });
      requestCanvasSave();
    },
    [isReadonly, tldrawEditor, shape.id, shape.type],
  );

  const tiptapEditor = useStickyNoteEditor({
    content,
    editable: isEditing && !isReadonly,
    onUpdate: handleContentUpdate,
  });

  // Register/unregister tiptap editor in global map for toolbar access
  useEffect(() => {
    if (tiptapEditor && !isReadonly) {
      stickyNoteEditorMap.set(shape.id, tiptapEditor);
    }
    return () => {
      stickyNoteEditorMap.delete(shape.id);
    };
  }, [isReadonly, tiptapEditor, shape.id]);

  // Blur tiptap when no longer editing
  useEffect(() => {
    if (!isEditing && tiptapEditor?.isFocused) {
      tiptapEditor.commands.blur();
    }
  }, [isEditing, tiptapEditor]);

  // Auto-focus when entering edit mode
  useEffect(() => {
    if (isEditing && !isReadonly && tiptapEditor && !tiptapEditor.isFocused) {
      requestAnimationFrame(() => {
        tiptapEditor.commands.focus("end");
      });
    }
  }, [isEditing, isReadonly, tiptapEditor]);

  // Capture wheel only while editing and while the note can scroll internally.
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      handleEmbeddedCanvasWheel(el, e, { interactive: isEditing && !isReadonly });
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [isEditing, isReadonly]);

  return (
    <div
      style={{
        width: w,
        height: h,
        backgroundColor: colorDef.bg,
        color: colorDef.text,
        pointerEvents: "all",
        borderRadius: "4px",
        boxShadow:
          "0 22px 36px -18px rgba(0,0,0,0.55), 0 4px 10px rgba(0,0,0,0.25), 0 1px 0 rgba(255,255,255,0.35) inset",
      }}
      className="tl-shape-content flex flex-col overflow-hidden"
    >
      <InteractiveZone
        enabled={isEditing && !isReadonly}
        className="min-h-0 flex-1 overflow-hidden"
      >
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: click focuses editor */}
        <div
          ref={contentRef}
          style={{ fontSize }}
          className="h-full overflow-y-auto overscroll-contain p-4"
          onClick={
            isReadonly
              ? undefined
              : (e) => {
                  if (isEditing && tiptapEditor && e.target === e.currentTarget) {
                    tiptapEditor.commands.focus("end");
                  }
                }
          }
        >
          <EditorContent editor={tiptapEditor} />
        </div>
      </InteractiveZone>
    </div>
  );
}
