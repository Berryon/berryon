import type { TLScriptShape } from "@/lib/shapes/script/script-types";
import { ScrollIcon } from "@phosphor-icons/react";
import { EditorContent } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEditor, useValue } from "tldraw";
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
    <div style={{ position: "relative", width: w, height: h }}>
      <div
        className="absolute left-0 bottom-full w-full pb-1"
        style={{ pointerEvents: "all" }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {editingTitle ? (
          <div className="flex items-center gap-1 px-0.5 py-0.5">
            <ScrollIcon className="h-3 w-3 shrink-0 text-muted-foreground" />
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
              className="min-w-0 flex-1 border-none bg-transparent p-0 text-[11px] leading-tight text-muted-foreground outline-none"
            />
          </div>
        ) : (
          <div
            className="flex items-center gap-1 px-0.5 py-0.5"
            onDoubleClick={() => setEditingTitle(true)}
          >
            <ScrollIcon className="h-3 w-3 shrink-0 text-muted-foreground" />
            <span className="truncate text-[11px] leading-tight text-muted-foreground">
              {title || t("scriptShape.untitled")}
            </span>
          </div>
        )}
      </div>

      <div
        style={{ width: w, height: h, pointerEvents: "all" }}
        className="tl-shape-content flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-sm"
      >
        <InteractiveZone
          enabled={isSelected}
          className="script-editor min-h-0 flex-1 overflow-hidden"
        >
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: content area only focuses the editor when clicking empty space */}
          <div
            ref={contentRef}
            className="h-full overflow-y-auto px-3 py-2"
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
    </div>
  );
}
