import { ImageIcon, SparkleIcon, VideoCameraIcon } from "@phosphor-icons/react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TLShapeId } from "tldraw";
import { useEditor, useReadonly, useValue } from "tldraw";
import { isComposingKey } from "@/lib/ime-keyboard";
import { getModelDisplayName } from "@/lib/model-display";
import { useAgentStore } from "@/stores/use-agent-store";

interface MediaLabelProps {
  shapeId: TLShapeId;
  name: string;
  type: "image" | "video";
  modelId?: string | null;
  modelName?: string | null;
  /** Natural pixel size of the media, shown top-right while hovered or selected. */
  naturalWidth?: number | null;
  naturalHeight?: number | null;
  onRename?: (newName: string) => void;
}

// Zoom-invariant CSS dimensions driven by `--canvas-inv-zoom` on the canvas container so
// panning and zooming trigger ZERO React re-renders across all media shapes.
const ICON_SIZE = "calc(12px * var(--canvas-inv-zoom, 1))";
const FONT_SIZE = "calc(12px * var(--canvas-inv-zoom, 1))";
const SPACING = "calc(4px * var(--canvas-inv-zoom, 1))";
const DOUBLE_SPACING = "calc(8px * var(--canvas-inv-zoom, 1))";
const PADDING_X = "calc(2px * var(--canvas-inv-zoom, 1))";
const PADDING_TOP = "calc(2px * var(--canvas-inv-zoom, 1))";
const PADDING_BOTTOM = "calc(4px * var(--canvas-inv-zoom, 1))";
const CHAT_BUTTON_SIZE = "calc(24px * var(--canvas-inv-zoom, 1))";
const CHAT_BUTTON_INSET = "calc(8px * var(--canvas-inv-zoom, 1))";
const RADIUS = "calc(6px * var(--canvas-inv-zoom, 1))";

function MediaLabelImpl({
  shapeId,
  name,
  type,
  modelId,
  modelName,
  naturalWidth,
  naturalHeight,
  onRename,
}: MediaLabelProps) {
  const normalizedModelId = modelId?.trim();
  // Prefer explicit tool/capability labels on `modelName`; fall back to model display names.
  const modelLabel =
    modelName?.trim() || (normalizedModelId ? getModelDisplayName(normalizedModelId) : undefined);

  const { t } = useTranslation("canvas");
  const editor = useEditor();
  const isReadonly = useReadonly();
  const Icon = type === "video" ? VideoCameraIcon : ImageIcon;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);
  const renameButtonRef = useRef<HTMLButtonElement>(null);
  const restoreRenameFocus = useRef(false);
  const isSelected = useValue(
    "label selected",
    () => editor.getSelectedShapeIds().includes(shapeId),
    [editor, shapeId],
  );
  const isHovered = useValue("label hovered", () => editor.getHoveredShapeId() === shapeId, [
    editor,
    shapeId,
  ]);
  const isOnlySelected = useValue("label only selected", () => {
    const ids = editor.getSelectedShapeIds();
    return ids.length === 1 && ids[0] === shapeId;
  }, [editor, shapeId]);
  const showDetails = isSelected || isHovered;
  const labelColor = isSelected ? "rgba(255,255,255,0.96)" : "var(--color-text-3)";
  const dimensions = naturalWidth && naturalHeight ? `${naturalWidth} × ${naturalHeight}` : null;
  const showAddToChat = type === "image" && isOnlySelected && !isReadonly;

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
    } else if (restoreRenameFocus.current) {
      restoreRenameFocus.current = false;
      renameButtonRef.current?.focus({ preventScroll: true });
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
            onBlur={() => {
              if (!restoreRenameFocus.current) commit();
            }}
            onKeyDownCapture={(e) => {
              e.stopPropagation();
              if (isComposingKey(e.nativeEvent) || e.repeat) return;
              if (e.key !== "Enter" && e.key !== "Escape") return;
              e.preventDefault();
              restoreRenameFocus.current = true;
              if (e.key === "Enter") commit();
              else {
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
      className="relative flex w-full items-center justify-between"
      style={{ pointerEvents: isReadonly ? "none" : "all", gap: DOUBLE_SPACING }}
      data-media-label=""
      onPointerDownCapture={stopPointerToCanvas}
      onPointerDown={stopPointerToCanvas}
    >
      <button
        ref={renameButtonRef}
        type="button"
        disabled={!canRename}
        aria-label={name || modelLabel || t("shapeMenu.rename")}
        onDoubleClick={handleDoubleClick}
        onClick={(event) => {
          if (event.detail === 0) handleDoubleClick(event);
        }}
        className="flex min-w-0 items-center"
        title={modelLabel || undefined}
        style={{
          gap: SPACING,
          paddingLeft: PADDING_X,
          paddingRight: PADDING_X,
          paddingTop: PADDING_TOP,
          paddingBottom: PADDING_BOTTOM,
          borderRadius: RADIUS,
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
      </button>
      {showDetails && dimensions ? (
        <span
          className="shrink-0 leading-tight tabular-nums"
          data-media-label-dimensions=""
          style={{
            fontSize: FONT_SIZE,
            color: labelColor,
            paddingRight: PADDING_X,
            paddingBottom: PADDING_BOTTOM,
            paddingTop: PADDING_TOP,
          }}
        >
          {dimensions}
        </span>
      ) : null}
      {showAddToChat ? (
        <button
          type="button"
          data-media-label-add-to-chat=""
          aria-label={t("imageTools.addToChat")}
          title={t("imageTools.addToChat")}
          className="absolute flex items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/75"
          style={{
            top: `calc(100% + ${CHAT_BUTTON_INSET})`,
            right: CHAT_BUTTON_INSET,
            height: CHAT_BUTTON_SIZE,
            minWidth: CHAT_BUTTON_SIZE,
            padding: `0 ${SPACING}`,
            gap: "calc(1px * var(--canvas-inv-zoom, 1))",
            fontSize: FONT_SIZE,
            zIndex: 2,
          }}
          onClick={(event) => {
            event.stopPropagation();
            useAgentStore.getState().requestComposerReference(shapeId);
          }}
        >
          <SparkleIcon style={{ width: ICON_SIZE, height: ICON_SIZE }} weight="fill" />
          <span aria-hidden="true" className="leading-none">
            +
          </span>
        </button>
      ) : null}
    </div>
  );
}

export const MediaLabel = memo(MediaLabelImpl);
