import { EditorContent } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEditor, useValue } from "tldraw";
import { handleEmbeddedCanvasWheel } from "@/lib/canvas-embedded-wheel";
import { requestCanvasSave } from "@/lib/canvas-events";
import type { TLScriptShape } from "@/lib/shapes/script/script-types";
import { getExpandedScriptHeight } from "./script-auto-height";
import { scriptEditorMap } from "./script-editor/script-editor-store";
import "./script-editor/script-editor.css";
import { useScriptEditor } from "./script-editor/use-script-editor";
import { InteractiveZone } from "./shape-container";

interface ScriptShapeComponentProps {
  shape: TLScriptShape;
}

export function ScriptShapeComponent({ shape }: ScriptShapeComponentProps) {
  const tldrawEditor = useEditor();
  const { t } = useTranslation("canvas");
  const { w, h, title, content } = shape.props;
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState(title);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const previousContentRef = useRef(content);

  const isSelected = useValue(
    "isSelected",
    () => tldrawEditor.getSelectedShapeIds().includes(shape.id),
    [tldrawEditor, shape.id],
  );

  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editingTitle) {
      setTitleValue(title);
    }
  }, [title, editingTitle]);

  useEffect(() => {
    if (editingTitle) {
      requestAnimationFrame(() => {
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
      });
    }
  }, [editingTitle]);

  // Keep browser swipe-back/zoom guarded, but only capture wheel while
  // the script is selected and can actually scroll internally.
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      handleEmbeddedCanvasWheel(el, e, { interactive: isSelected });
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [isSelected]);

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

  const commitTitle = useCallback(() => {
    setEditingTitle(false);
    const trimmed = titleValue.trim();
    if (trimmed !== title) {
      tldrawEditor.updateShape<TLScriptShape>({
        id: shape.id,
        type: shape.type,
        props: { title: trimmed },
      });
    }
  }, [shape.id, shape.type, title, titleValue, tldrawEditor]);

  const tiptapEditor = useScriptEditor({
    content,
    editable: isSelected,
    onUpdate: handleContentUpdate,
  });

  useEffect(() => {
    if (previousContentRef.current === content) return;
    previousContentRef.current = content;
    const frame = requestAnimationFrame(() => {
      const element = contentRef.current;
      if (!element) return;
      const nextHeight = getExpandedScriptHeight(h, element.clientHeight, element.scrollHeight);
      if (nextHeight === h) return;
      tldrawEditor.updateShape<TLScriptShape>({
        id: shape.id,
        type: shape.type,
        props: { h: nextHeight },
      });
      requestCanvasSave();
    });
    return () => cancelAnimationFrame(frame);
  }, [content, h, shape.id, shape.type, tldrawEditor]);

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

  const displayTitle = title?.trim() || t("scriptShape.untitled");

  return (
    <div
      style={{
        width: w,
        height: h,
        pointerEvents: "all",
        background: "rgba(20, 20, 24, 0.88)",
        boxShadow: "0 24px 48px -20px rgba(0, 0, 0, 0.75), 0 1px 0 rgba(255,255,255,0.03) inset",
      }}
      className="tl-shape-content flex flex-col overflow-hidden rounded-xl border border-border backdrop-blur-xl"
    >
      {/* Scene header — in-card, screenplay style */}
      <div
        data-script-header
        className="shrink-0 border-b border-border/60 px-5 pb-2 pt-3"
        style={{ pointerEvents: "all" }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {editingTitle ? (
          <input
            ref={titleInputRef}
            type="text"
            value={titleValue}
            onChange={(e) => setTitleValue(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") commitTitle();
              if (e.key === "Escape") {
                setTitleValue(title);
                setEditingTitle(false);
              }
            }}
            className="w-full border-none bg-transparent p-0 text-[10px] uppercase leading-tight tracking-[0.18em] text-muted-foreground outline-hidden"
          />
        ) : (
          <div
            className="truncate text-[10px] uppercase leading-tight tracking-[0.18em] text-muted-foreground"
            onDoubleClick={() => setEditingTitle(true)}
          >
            {displayTitle}
          </div>
        )}
      </div>

      {/* Content */}
      <InteractiveZone
        enabled={isSelected}
        className="script-editor min-h-0 flex-1 overflow-hidden"
      >
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: content area only focuses the editor when clicking empty space */}
        <div
          ref={contentRef}
          data-script-content
          className="h-full overflow-y-auto overscroll-contain px-5 py-4"
          onClick={(e) => {
            // Click on empty area (not on tiptap content) → focus editor at end
            if (isSelected && tiptapEditor && e.target === e.currentTarget) {
              tiptapEditor.commands.focus("end");
            }
          }}
        >
          <EditorContent editor={tiptapEditor} />
        </div>
      </InteractiveZone>
    </div>
  );
}
