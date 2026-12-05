import {
  TextAlignCenter,
  TextAlignLeft,
  TextAlignRight,
  TextB,
  TextItalic,
  Trash,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { type TLShapeId, useEditor } from "tldraw";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  STICKY_NOTE_COLORS,
  type StickyNoteColor,
} from "@/lib/shapes/sticky-note/sticky-note-colors";
import {
  STICKY_NOTE_FONT_SIZES,
  STICKY_NOTE_SHAPE_TYPE,
  type StickyNoteFontSize,
  type TLStickyNoteShape,
} from "@/lib/shapes/sticky-note/sticky-note-types";
import { stickyNoteEditorMap } from "./sticky-note-editor-store";

const colorEntries = Object.entries(STICKY_NOTE_COLORS) as [
  StickyNoteColor,
  (typeof STICKY_NOTE_COLORS)[StickyNoteColor],
][];

export function StickyNoteToolbar() {
  const editor = useEditor();
  const [selectedShapeId, setSelectedShapeId] = useState<TLShapeId | null>(null);
  const [toolbarPosition, setToolbarPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [, setForceUpdate] = useState(0);

  // Track dragging state ONLY while a sticky note is selected (zero idle polling timers).
  useEffect(() => {
    if (!selectedShapeId) {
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
  }, [editor, selectedShapeId]);

  // Update selection and position with referential equality guards
  const updateSelection = useCallback(() => {
    const selectedShapes = editor.getSelectedShapes();
    const shape = selectedShapes[0];
    if (selectedShapes.length === 1 && shape.type === STICKY_NOTE_SHAPE_TYPE) {
      setSelectedShapeId((prev) => (prev === shape.id ? prev : shape.id));
      const bounds = editor.getShapePageBounds(shape.id);
      if (bounds) {
        const screenPoint = editor.pageToScreen({ x: bounds.x + bounds.w / 2, y: bounds.y });
        const nextX = screenPoint.x;
        const nextY = screenPoint.y - 60;
        setToolbarPosition((prev) =>
          prev && prev.x === nextX && prev.y === nextY ? prev : { x: nextX, y: nextY },
        );
      }
    } else {
      setSelectedShapeId((prev) => (prev === null ? prev : null));
      setToolbarPosition((prev) => (prev === null ? prev : null));
    }
  }, [editor]);

  // Listen for selection and camera changes
  useEffect(() => {
    updateSelection();
    const dispose = editor.store.listen(() => updateSelection());
    return () => dispose();
  }, [editor, updateSelection]);

  // Re-render on tiptap state changes
  const tiptapEditor = selectedShapeId ? stickyNoteEditorMap.get(selectedShapeId) : undefined;
  useEffect(() => {
    if (!tiptapEditor) return;
    const handler = () => setForceUpdate((n) => n + 1);
    tiptapEditor.on("transaction", handler);
    return () => {
      tiptapEditor.off("transaction", handler);
    };
  }, [tiptapEditor]);

  // Get current shape
  const getShape = (): TLStickyNoteShape | null => {
    if (!selectedShapeId) return null;
    const shape = editor.getShape(selectedShapeId);
    if (!shape || shape.type !== STICKY_NOTE_SHAPE_TYPE) return null;
    return shape as TLStickyNoteShape;
  };

  // Font size change handler
  const handleFontSizeChange = (fontSize: StickyNoteFontSize) => {
    const shape = getShape();
    if (!shape) return;
    editor.updateShape({
      id: shape.id,
      type: STICKY_NOTE_SHAPE_TYPE,
      props: { ...shape.props, fontSize },
    });
    requestCanvasSave();
  };

  // Color change handler
  const handleColorChange = (color: StickyNoteColor) => {
    const shape = getShape();
    if (!shape) return;
    editor.updateShape({
      id: shape.id,
      type: STICKY_NOTE_SHAPE_TYPE,
      props: { ...shape.props, color },
    });
    requestCanvasSave();
    setColorPickerOpen(false);
  };

  // Delete handler
  const handleDelete = () => {
    if (!selectedShapeId) return;
    editor.deleteShapes([selectedShapeId]);
  };

  // Hide when nothing selected, no position, or during drag
  if (!selectedShapeId || !toolbarPosition || isDragging) {
    return null;
  }

  const shape = getShape();
  if (!shape) return null;

  const currentColor = shape.props.color;
  const currentColorValue = STICKY_NOTE_COLORS[currentColor];

  const currentFontSize = shape.props.fontSize;
  const isBold = tiptapEditor?.isActive("bold") ?? false;
  const isItalic = tiptapEditor?.isActive("italic") ?? false;
  const isAlignLeft =
    tiptapEditor?.isActive({ textAlign: "left" }) ??
    (!tiptapEditor?.isActive({ textAlign: "center" }) &&
      !tiptapEditor?.isActive({ textAlign: "right" }));
  const isAlignCenter = tiptapEditor?.isActive({ textAlign: "center" }) ?? false;
  const isAlignRight = tiptapEditor?.isActive({ textAlign: "right" }) ?? false;

  const btnBase =
    "flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";
  const btnActive =
    "flex h-8 w-8 items-center justify-center rounded-full bg-accent text-foreground transition-colors hover:bg-accent hover:text-foreground";
  const divider = "mx-0.5 h-5 w-px bg-border";

  return (
    <div
      className="pointer-events-auto fixed z-50 flex items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-popover/75 px-2 py-2 backdrop-blur-md"
      style={{
        left: toolbarPosition.x,
        top: toolbarPosition.y,
        transform: "translateX(-50%)",
      }}
      onWheel={(e) => {
        if (Math.abs(e.deltaX) > 0) e.preventDefault();
        e.stopPropagation();
      }}
    >
      {/* Color picker */}
      <Popover open={colorPickerOpen} onOpenChange={setColorPickerOpen}>
        <PopoverTrigger asChild>
          <button type="button" className={btnBase} title="Color">
            <div
              className="h-5 w-5 rounded-full border border-border/80"
              style={{ backgroundColor: currentColorValue.bg }}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="w-auto p-3"
          side="top"
          sideOffset={8}
          onWheel={(e) => {
            if (Math.abs(e.deltaX) > 0) e.preventDefault();
            e.stopPropagation();
          }}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <div className="grid grid-cols-4 gap-2">
            {colorEntries.map(([key, value]) => (
              <button
                key={key}
                type="button"
                className={`h-7 w-7 cursor-pointer rounded-full border-2 transition-colors ${
                  currentColor === key ? "border-foreground" : "border-transparent"
                }`}
                style={{ backgroundColor: value.bg }}
                onClick={() => handleColorChange(key)}
              />
            ))}
          </div>
        </PopoverContent>
      </Popover>

      {/* Separator */}
      <div className={divider} />

      {/* Font size */}
      <select
        value={currentFontSize}
        onChange={(e) => handleFontSizeChange(Number(e.target.value) as StickyNoteFontSize)}
        className="h-7 rounded-md bg-transparent px-1 text-[13px] text-foreground outline-hidden hover:bg-accent"
      >
        {STICKY_NOTE_FONT_SIZES.map((size) => (
          <option key={size} value={size}>
            {size}
          </option>
        ))}
      </select>

      {/* Separator */}
      <div className={divider} />

      {/* Bold */}
      <button
        type="button"
        className={isBold ? btnActive : btnBase}
        title="Bold"
        onClick={() => tiptapEditor?.chain().focus().toggleBold().run()}
      >
        <TextB className="h-4 w-4" />
      </button>

      {/* Italic */}
      <button
        type="button"
        className={isItalic ? btnActive : btnBase}
        title="Italic"
        onClick={() => tiptapEditor?.chain().focus().toggleItalic().run()}
      >
        <TextItalic className="h-4 w-4" />
      </button>

      {/* Separator */}
      <div className={divider} />

      {/* Text align left */}
      <button
        type="button"
        className={isAlignLeft ? btnActive : btnBase}
        title="Align left"
        onClick={() => tiptapEditor?.chain().focus().setTextAlign("left").run()}
      >
        <TextAlignLeft className="h-4 w-4" />
      </button>

      {/* Text align center */}
      <button
        type="button"
        className={isAlignCenter ? btnActive : btnBase}
        title="Align center"
        onClick={() => tiptapEditor?.chain().focus().setTextAlign("center").run()}
      >
        <TextAlignCenter className="h-4 w-4" />
      </button>

      {/* Text align right */}
      <button
        type="button"
        className={isAlignRight ? btnActive : btnBase}
        title="Align right"
        onClick={() => tiptapEditor?.chain().focus().setTextAlign("right").run()}
      >
        <TextAlignRight className="h-4 w-4" />
      </button>

      {/* Separator */}
      <div className={divider} />

      {/* Delete */}
      <button
        type="button"
        className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
        title="Delete"
        onClick={handleDelete}
      >
        <Trash className="h-4 w-4" />
      </button>
    </div>
  );
}
