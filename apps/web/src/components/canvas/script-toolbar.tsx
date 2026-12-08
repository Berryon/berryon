import {
  ListBulletsIcon,
  ListNumbersIcon,
  MinusIcon,
  ParagraphIcon,
  TextBIcon,
  TextHOneIcon,
  TextHThreeIcon,
  TextHTwoIcon,
  TextItalicIcon,
} from "@phosphor-icons/react";
import type { Editor } from "@tiptap/react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor } from "tldraw";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { scriptEditorMap } from "./script-editor/script-editor-store";

function ToolbarButton({
  onClick,
  active,
  children,
  title,
}: {
  onClick: () => void;
  active?: boolean;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        e.preventDefault(); // Prevent tiptap from losing focus
        onClick();
      }}
      title={title}
      className={`rounded-[8px] p-1 transition-colors ${
        active
          ? "bg-accent text-foreground"
          : "text-muted-foreground hover:bg-accent/80 hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function Separator() {
  return <div className="mx-0.5 h-4 w-px bg-border/80" />;
}

function FormatButtons({ tiptap }: { tiptap: Editor }) {
  const { t } = useTranslation("canvas");
  const iconSize = "h-3.5 w-3.5";

  return (
    <>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleHeading({ level: 1 }).run()}
        active={tiptap.isActive("heading", { level: 1 })}
        title={t("scriptToolbar.heading1")}
      >
        <TextHOneIcon className={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleHeading({ level: 2 }).run()}
        active={tiptap.isActive("heading", { level: 2 })}
        title={t("scriptToolbar.heading2")}
      >
        <TextHTwoIcon className={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleHeading({ level: 3 }).run()}
        active={tiptap.isActive("heading", { level: 3 })}
        title={t("scriptToolbar.heading3")}
      >
        <TextHThreeIcon className={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().setParagraph().run()}
        active={tiptap.isActive("paragraph") && !tiptap.isActive("heading")}
        title={t("scriptToolbar.paragraph")}
      >
        <ParagraphIcon className={iconSize} />
      </ToolbarButton>

      <Separator />

      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleBold().run()}
        active={tiptap.isActive("bold")}
        title={t("scriptToolbar.bold")}
      >
        <TextBIcon className={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleItalic().run()}
        active={tiptap.isActive("italic")}
        title={t("scriptToolbar.italic")}
      >
        <TextItalicIcon className={iconSize} />
      </ToolbarButton>

      <Separator />

      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleBulletList().run()}
        active={tiptap.isActive("bulletList")}
        title={t("scriptToolbar.bulletList")}
      >
        <ListBulletsIcon className={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleOrderedList().run()}
        active={tiptap.isActive("orderedList")}
        title={t("scriptToolbar.orderedList")}
      >
        <ListNumbersIcon className={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().setHorizontalRule().run()}
        title={t("scriptToolbar.divider")}
      >
        <MinusIcon className={iconSize} />
      </ToolbarButton>
    </>
  );
}

export function ScriptToolbar() {
  const editor = useEditor();
  const [selectedScriptId, setSelectedScriptId] = useState<TLShapeId | null>(null);
  const [toolbarPosition, setToolbarPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [, forceUpdate] = useState(0);

  // Track dragging ONLY while a script shape is selected (zero idle polling timers).
  useEffect(() => {
    if (!selectedScriptId) {
      setIsDragging(false);
      return;
    }
    const checkDragging = () => {
      const next = editor.inputs.isDragging;
      setIsDragging((prev) => (prev === next ? prev : next));
    };
    checkDragging();
    const interval = setInterval(checkDragging, 50);
    return () => clearInterval(interval);
  }, [editor, selectedScriptId]);

  // Track selection with referential equality guards
  const updateSelection = useCallback(() => {
    const shapes = editor.getSelectedShapes();
    const shape = shapes[0];
    if (shapes.length === 1 && shape.type === SCRIPT_SHAPE_TYPE) {
      setSelectedScriptId((prev) => (prev === shape.id ? prev : shape.id));
      const bounds = editor.getShapePageBounds(shape.id);
      if (bounds) {
        const screenPoint = editor.pageToScreen({ x: bounds.x + bounds.w / 2, y: bounds.y });
        const nextX = screenPoint.x;
        const nextY = screenPoint.y - 48;
        setToolbarPosition((prev) =>
          prev && prev.x === nextX && prev.y === nextY ? prev : { x: nextX, y: nextY },
        );
      }
    } else {
      setSelectedScriptId((prev) => (prev === null ? prev : null));
      setToolbarPosition((prev) => (prev === null ? prev : null));
    }
  }, [editor]);

  useEffect(() => {
    updateSelection();
    const dispose = editor.store.listen(() => updateSelection());
    return () => dispose();
  }, [editor, updateSelection]);

  // Get the tiptap editor for the selected script shape
  const tiptapEditor = selectedScriptId ? (scriptEditorMap.get(selectedScriptId) ?? null) : null;

  // Listen to tiptap editor state changes to re-render active states
  useEffect(() => {
    if (!tiptapEditor) return;
    const handler = () => forceUpdate((n) => n + 1);
    tiptapEditor.on("selectionUpdate", handler);
    tiptapEditor.on("transaction", handler);
    return () => {
      tiptapEditor.off("selectionUpdate", handler);
      tiptapEditor.off("transaction", handler);
    };
  }, [tiptapEditor]);

  if (!selectedScriptId || !toolbarPosition || isDragging || !tiptapEditor) return null;

  return (
    <div
      className="pointer-events-auto fixed z-50 flex items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-popover/75 backdrop-blur-md px-2 py-2"
      style={{
        left: toolbarPosition.x,
        top: toolbarPosition.y,
        transform: "translateX(-50%)",
      }}
    >
      <FormatButtons tiptap={tiptapEditor} />
    </div>
  );
}
