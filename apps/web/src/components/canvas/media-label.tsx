import { ImageIcon, VideoCameraIcon } from "@phosphor-icons/react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { TLShapeId } from "tldraw";
import { useEditor, useReadonly, useValue } from "tldraw";
import { isComposingKey } from "@/lib/ime-keyboard";
import { getModelDisplayName } from "@/lib/model-display";
import { getModelIcon } from "@/lib/model-icons";

interface MediaLabelProps {
  shapeId: TLShapeId;
  name: string;
  type: "image" | "video";
  modelId?: string | null;
  modelName?: string | null;
  onRename?: (newName: string) => void;
}

// Zoom-invariant CSS dimensions driven by `--canvas-inv-zoom` on the canvas container so
// panning and zooming trigger ZERO React re-renders across all media shapes.
const ICON_SIZE = "calc(12px * var(--canvas-inv-zoom, 1))";
const MODEL_ICON_SIZE = "calc(10px * var(--canvas-inv-zoom, 1))";
const FONT_SIZE = "calc(12px * var(--canvas-inv-zoom, 1))";
const SPACING = "calc(4px * var(--canvas-inv-zoom, 1))";
const DOUBLE_SPACING = "calc(8px * var(--canvas-inv-zoom, 1))";
const PADDING_X = "calc(2px * var(--canvas-inv-zoom, 1))";
const PADDING_TOP = "calc(2px * var(--canvas-inv-zoom, 1))";
const PADDING_BOTTOM = "calc(4px * var(--canvas-inv-zoom, 1))";
const MODEL_PADDING = "calc(2px * var(--canvas-inv-zoom, 1)) calc(6px * var(--canvas-inv-zoom, 1))";
const RADIUS = "calc(6px * var(--canvas-inv-zoom, 1))";

function MediaLabelImpl({ shapeId, name, type, modelId, modelName, onRename }: MediaLabelProps) {
  const normalizedModelId = modelId?.trim();
  const modelLabel = normalizedModelId ? getModelDisplayName(normalizedModelId) : modelName?.trim();
  const ModelIcon = normalizedModelId ? getModelIcon(normalizedModelId).Mono : null;

  const editor = useEditor();
  const isReadonly = useReadonly();
  const Icon = type === "video" ? VideoCameraIcon : ImageIcon;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);
  const isSelected = useValue(
    "label selected",
    () => editor.getSelectedShapeIds().includes(shapeId),
    [editor, shapeId],
  );
  const labelColor = isSelected ? "rgba(255,255,255,0.96)" : "var(--color-text-3)";

  // Sync external name changes
  useEffect(() => {
    if (!editing) setValue(name);
  }, [name, editing]);

  useEffect(() => {
    if (isReadonly) setEditing(false);
  }, [isReadonly]);

  // Focus + select all when entering edit mode
  useEffect(() => {
    if (editing) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [editing]);

  const commit = useCallback(() => {
    setEditing(false);
    const trimmed = value.trim();
    if (trimmed && trimmed !== name && onRename) {
      onRename(trimmed);
    } else {
      setValue(name); // revert
    }
  }, [value, name, onRename]);

  const stopPointerToCanvas = useCallback((e: React.PointerEvent) => {
    e.stopPropagation();
  }, []);

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      if (!onRename || isReadonly) return;
      // Stop propagation so tldraw doesn't enter crop/edit mode
      e.stopPropagation();
      e.preventDefault();
      setEditing(true);
    },
    [isReadonly, onRename],
  );

  const canRename = Boolean(onRename) && !isReadonly;
  if (!name && !modelLabel && !canRename) return null;

  if (editing) {
    return (
      <div
        className="flex items-center"
        style={{ pointerEvents: "all" }}
        data-media-label=""
        onPointerDownCapture={stopPointerToCanvas}
        onPointerDown={stopPointerToCanvas}
      >
        <div
          className="flex items-center"
          style={{
            gap: SPACING,
            paddingLeft: PADDING_X,
            paddingRight: PADDING_X,
            paddingTop: PADDING_TOP,
            paddingBottom: PADDING_BOTTOM,
          }}
        >
          <Icon
            className="shrink-0"
            style={{ width: ICON_SIZE, height: ICON_SIZE, color: labelColor }}
          />
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (isComposingKey(e.nativeEvent)) return;
              if (e.key === "Enter") commit();
              if (e.key === "Escape") {
                setValue(name);
                setEditing(false);
              }
            }}
            className="min-w-0 flex-1 border-none bg-transparent p-0 leading-tight outline-hidden"
            style={{ fontSize: FONT_SIZE, color: labelColor }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex w-full items-center justify-between"
      style={{ pointerEvents: isReadonly ? "none" : "all", gap: DOUBLE_SPACING }}
      data-media-label=""
      onPointerDownCapture={stopPointerToCanvas}
      onPointerDown={stopPointerToCanvas}
      onDoubleClick={canRename ? handleDoubleClick : undefined}
    >
      <div
        className="flex min-w-0 items-center"
        style={{
          gap: SPACING,
          paddingLeft: PADDING_X,
          paddingRight: PADDING_X,
          paddingTop: PADDING_TOP,
          paddingBottom: PADDING_BOTTOM,
          borderRadius: RADIUS,
          background: modelLabel ? "hsl(var(--background) / 0.72)" : undefined,
        }}
      >
        <Icon
          className="shrink-0"
          style={{ width: ICON_SIZE, height: ICON_SIZE, color: labelColor }}
        />
        <span
          className="min-w-0 truncate leading-tight"
          style={{ fontSize: FONT_SIZE, color: labelColor }}
        >
          {name}
        </span>
      </div>
      {modelLabel ? (
        <span
          className="flex shrink-0 items-center truncate leading-tight"
          style={{
            maxWidth: "62%",
            gap: SPACING,
            padding: MODEL_PADDING,
            borderRadius: RADIUS,
            background: "hsl(var(--background) / 0.86)",
            border: modelLabel ? "1px solid hsl(var(--border) / 0.32)" : undefined,
            color: labelColor,
            fontSize: FONT_SIZE,
            position: "relative",
            zIndex: 2,
          }}
        >
          {ModelIcon ? (
            <span
              aria-hidden="true"
              className="flex shrink-0 items-center"
              style={{ width: MODEL_ICON_SIZE, height: MODEL_ICON_SIZE }}
            >
              <ModelIcon className="h-full w-full shrink-0 opacity-80" />
            </span>
          ) : null}
          <span className="min-w-0 truncate">{modelLabel}</span>
        </span>
      ) : null}
    </div>
  );
}

export const MediaLabel = memo(MediaLabelImpl);
