/**
 * MediaLabel — name label displayed above image/video shapes on canvas.
 * Rendered inside the shape's HTMLContainer, positioned above the media content.
 * Double-click to edit the name inline.
 */

import { ImageIcon, VideoCameraIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";

interface MediaLabelProps {
  name: string;
  type: "image" | "video";
  onRename?: (newName: string) => void;
}

export function MediaLabel({ name, type, onRename }: MediaLabelProps) {
  if (!name && !onRename) return null;

  const Icon = type === "video" ? VideoCameraIcon : ImageIcon;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);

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
        className="flex items-center gap-1 px-0.5 pb-1 pt-0.5"
        style={{ pointerEvents: "all" }}
        data-media-label=""
        onPointerDownCapture={stopPointerToCanvas}
        onPointerDown={stopPointerToCanvas}
      >
        <Icon className="h-3 w-3 shrink-0 text-muted-foreground" />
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
          className="min-w-0 flex-1 border-none bg-transparent p-0 text-[11px] leading-tight text-muted-foreground outline-none"
        />
      </div>
    );
  }

  return (
    <div
      className="flex items-center gap-1 px-0.5 pb-1 pt-0.5"
      style={{ pointerEvents: "all" }}
      data-media-label=""
      onPointerDownCapture={stopPointerToCanvas}
      onPointerDown={stopPointerToCanvas}
      onDoubleClick={handleDoubleClick}
    >
      <Icon className="h-3 w-3 shrink-0 text-muted-foreground" />
      <span className="truncate text-[11px] leading-tight text-muted-foreground">{name}</span>
    </div>
  );
}
