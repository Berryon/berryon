/**
 * MediaLabel — name label displayed above image/video shapes on canvas.
 * Rendered inside the shape's HTMLContainer, positioned above the media content.
 * Double-click to edit the name inline.
 */

import { ImageIcon, VideoCameraIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TLShapeId } from "tldraw";
import { useEditor, useValue } from "tldraw";

interface MediaLabelProps {
  shapeId: TLShapeId;
  name: string;
  type: "image" | "video";
  onRename?: (newName: string) => void;
}

export function MediaLabel({ shapeId, name, type, onRename }: MediaLabelProps) {
  if (!name && !onRename) return null;

  const editor = useEditor();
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
  const fontSize = 12 * inverseZoom;
  const spacing = 4 * inverseZoom;
  const paddingX = 2 * inverseZoom;
  const paddingTop = 2 * inverseZoom;
  const paddingBottom = 4 * inverseZoom;
  const labelColor = isSelected ? "rgba(255,255,255,0.96)" : "var(--color-text-3)";

  // Sync external name changes
  useEffect(() => {
    if (!editing) setValue(name);
  }, [name, editing]);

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
      if (!onRename) return;
      // Stop propagation so tldraw doesn't enter crop/edit mode
      e.stopPropagation();
      e.preventDefault();
      setEditing(true);
    },
    [onRename],
  );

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
              if (e.key === "Enter") commit();
              if (e.key === "Escape") {
                setValue(name);
                setEditing(false);
              }
            }}
            className="min-w-0 flex-1 border-none bg-transparent p-0 leading-tight outline-none"
            style={{ fontSize: `${fontSize}px`, color: labelColor }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex items-center"
      style={{ pointerEvents: "all" }}
      data-media-label=""
      onPointerDownCapture={stopPointerToCanvas}
      onPointerDown={stopPointerToCanvas}
      onDoubleClick={handleDoubleClick}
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
        <span
          className="truncate leading-tight"
          style={{ fontSize: `${fontSize}px`, color: labelColor }}
        >
          {name}
        </span>
      </div>
    </div>
  );
}
