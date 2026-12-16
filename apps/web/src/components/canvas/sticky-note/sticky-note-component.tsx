import { EditorContent } from "@tiptap/react";
import { memo, useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor, useReadonly, useValue } from "tldraw";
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

/**
 * Mount ProseMirror/TipTap ONLY while a sticky note is actively being edited (or selected for
 * toolbar formatting). Idle notes on the board render lightweight DOM with zero editor instances.
 */
function ActiveStickyNoteEditor({
  shapeId,
  content,
  editable,
  isEditing,
  onUpdate,
}: {
  shapeId: TLShapeId;
  content: string;
  editable: boolean;
  isEditing: boolean;
  onUpdate: (markdown: string) => void;
}) {
  const tiptapEditor = useStickyNoteEditor({
    content,
    editable,
    onUpdate,
  });

  useEffect(() => {
    if (tiptapEditor) {
      stickyNoteEditorMap.set(shapeId, tiptapEditor);
    }
    return () => {
      stickyNoteEditorMap.delete(shapeId);
    };
  }, [tiptapEditor, shapeId]);

  useEffect(() => {
    if (!isEditing && tiptapEditor?.isFocused) {
      tiptapEditor.commands.blur();
    }
  }, [isEditing, tiptapEditor]);

  useEffect(() => {
    if (isEditing && editable && tiptapEditor && !tiptapEditor.isFocused) {
      requestAnimationFrame(() => {
        tiptapEditor.commands.focus("end");
      });
    }
  }, [isEditing, editable, tiptapEditor]);

  return <EditorContent editor={tiptapEditor} />;
}

export const StickyNoteShapeComponent = memo(function StickyNoteShapeComponent({
  shape,
}: StickyNoteShapeComponentProps) {
  const { t } = useTranslation("canvas");
  const tldrawEditor = useEditor();
  const isReadonly = useReadonly();
  const { w, h, color, content, fontSize } = shape.props;
  const colorDef = STICKY_NOTE_COLORS[color] ?? STICKY_NOTE_COLORS.yellow;
  const contentRef = useRef<HTMLElement>(null);
  const dirtyWhileEditingRef = useRef(false);

  const isEditing = useValue("isEditing", () => tldrawEditor.getEditingShapeId() === shape.id, [
    tldrawEditor,
    shape.id,
  ]);
  const isSelected = useValue(
    "sticky selected",
    () => tldrawEditor.getSelectedShapeIds().includes(shape.id),
    [tldrawEditor, shape.id],
  );
  const mountTipTap = !isReadonly && (isEditing || isSelected);

  // Never fire an immediate full-snapshot PATCH on every keystroke; tldraw's debounced
  // autosave persists edits and exiting edit mode flushes any pending dirty edit.
  const handleContentUpdate = useCallback(
    (markdown: string) => {
      if (isReadonly) return;
      dirtyWhileEditingRef.current = true;
      tldrawEditor.updateShape<TLStickyNoteShape>({
        id: shape.id,
        type: shape.type,
        props: { content: markdown },
      });
    },
    [isReadonly, tldrawEditor, shape.id, shape.type],
  );

  // Flush save once when finishing an editing session with changes.
  useEffect(() => {
    if (!isEditing && dirtyWhileEditingRef.current) {
      dirtyWhileEditingRef.current = false;
      requestCanvasSave(undefined, true);
    }
  }, [isEditing]);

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
        <section
          aria-label={t("rail.shapeTools.stickyNote")}
          ref={contentRef}
          style={{ fontSize }}
          className="h-full overflow-y-auto overscroll-contain p-4"
          onClick={
            isReadonly
              ? undefined
              : (e) => {
                  const activeEditor = stickyNoteEditorMap.get(shape.id);
                  if (isEditing && activeEditor && e.target === e.currentTarget) {
                    activeEditor.commands.focus("end");
                  }
                }
          }
        >
          {mountTipTap ? (
            <ActiveStickyNoteEditor
              shapeId={shape.id}
              content={content}
              editable={isEditing && !isReadonly}
              isEditing={isEditing}
              onUpdate={handleContentUpdate}
            />
          ) : (
            <div className="ProseMirror whitespace-pre-wrap wrap-break-word">{content}</div>
          )}
        </section>
      </InteractiveZone>
    </div>
  );
});
