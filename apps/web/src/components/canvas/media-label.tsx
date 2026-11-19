import { isComposingKey } from "@/lib/ime-keyboard";
/**
 * MediaLabel — name label displayed above image/video shapes on canvas.
 * Rendered inside the shape's HTMLContainer, positioned above the media content.
 * Double-click to edit the name inline.
 */

import { ImageIcon, VideoCameraIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TLShapeId } from "tldraw";
import { useEditor, useReadonly, useValue } from "tldraw";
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

export function MediaLabel({ shapeId, name, type, modelId, modelName, onRename }: MediaLabelProps) {
  const normalizedModelId = modelId?.trim();
  const modelLabel = normalizedModelId ? getModelDisplayName(normalizedModelId) : modelName?.trim();
  const ModelIcon = normalizedModelId ? getModelIcon(normalizedModelId).Mono : null;

  const editor = useEditor();
  const isReadonly = useReadonly();
  const Icon = type === "video" ? VideoCameraIcon : ImageIcon;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);
  const zoom = useValue("label zoom", () => editor.getZoomLevel(), [editor]);
  const isSelected = useValue(
    "label selected",
    () => editor.getSelectedShapeIds().includes(shapeId),
    [editor, shapeId],
  );
  const inverseZoom = zoom > 0 ? 1 / zoom : 1;
  const iconSize = 12 * inverseZoom;
  const modelIconSize = 10 * inverseZoom;
  const fontSize = 12 * inverseZoom;
  const spacing = 4 * inverseZoom;
  const paddingX = 2 * inverseZoom;
  const paddingTop = 2 * inverseZoom;
  const paddingBottom = 4 * inverseZoom;
  const modelPaddingX = 6 * inverseZoom;
  const modelPaddingY = 2 * inverseZoom;
  const radius = 6 * inverseZoom;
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
            gap: `${spacing}px`,
            paddingLeft: `${paddingX}px`,
            paddingRight: `${paddingX}px`,
            paddingTop: `${paddingTop}px`,
            paddingBottom: `${paddingBottom}px`,
          }}
        >
          <Icon
            className="shrink-0"
            style={{ width: `${iconSize}px`, height: `${iconSize}px`, color: labelColor }}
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
            style={{ fontSize: `${fontSize}px`, color: labelColor }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex w-full items-center justify-between"
      style={{ pointerEvents: isReadonly ? "none" : "all", gap: `${spacing * 2}px` }}
      data-media-label=""
      onPointerDownCapture={stopPointerToCanvas}
      onPointerDown={stopPointerToCanvas}
      onDoubleClick={canRename ? handleDoubleClick : undefined}
    >
      <div
        className="flex min-w-0 items-center"
        style={{
          gap: `${spacing}px`,
          paddingLeft: `${paddingX}px`,
          paddingRight: `${paddingX}px`,
          paddingTop: `${paddingTop}px`,
          paddingBottom: `${paddingBottom}px`,
          borderRadius: `${radius}px`,
          background: modelLabel ? "hsl(var(--background) / 0.2)" : undefined,
          backdropFilter: modelLabel ? `blur(${Math.max(2, 2 * inverseZoom)}px)` : undefined,
        }}
      >
        <Icon
          className="shrink-0"
          style={{ width: `${iconSize}px`, height: `${iconSize}px`, color: labelColor }}
        />
        <span
          className="min-w-0 truncate leading-tight"
          style={{ fontSize: `${fontSize}px`, color: labelColor }}
        >
          {name}
        </span>
      </div>
      {modelLabel ? (
        <span
          className="flex shrink-0 items-center truncate leading-tight"
          style={{
            maxWidth: "62%",
            gap: `${spacing}px`,
            padding: `${modelPaddingY}px ${modelPaddingX}px`,
            borderRadius: `${radius}px`,
            background: "hsl(var(--background) / 0.72)",
            border: modelLabel ? "1px solid hsl(var(--border) / 0.32)" : undefined,
            backdropFilter: `blur(${Math.max(4, 4 * inverseZoom)}px)`,
            color: labelColor,
            fontSize: `${fontSize}px`,
            position: "relative",
            zIndex: 2,
          }}
        >
          {ModelIcon ? (
            <span aria-hidden="true" className="flex shrink-0 items-center">
              <ModelIcon className="shrink-0 opacity-80" size={modelIconSize} />
            </span>
          ) : null}
          <span className="min-w-0 truncate">{modelLabel}</span>
        </span>
      ) : null}
    </div>
  );
}
