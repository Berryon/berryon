import { FilmStripIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEditor, useReadonly } from "tldraw";
import { handleEmbeddedCanvasWheel } from "@/lib/canvas-embedded-wheel";
import {
  getStoryboardShotTypeLabelKey,
  normalizeStoryboardShotType,
  STORYBOARD_SHOT_TYPE_OPTIONS,
} from "@/lib/shapes/storyboard-table/storyboard-shot-types";
import type {
  StoryboardRow,
  TLStoryboardTableShape,
} from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { InteractiveZone, ShapeContainer } from "../shape-container";

interface Column {
  key: keyof StoryboardRow;
  labelKey: string;
  width: string;
  editable: boolean;
  type: "text" | "textarea" | "select";
}

const COLUMNS: Column[] = [
  { key: "name", labelKey: "name", width: "80px", editable: true, type: "text" },
  { key: "timeRange", labelKey: "timeRange", width: "72px", editable: true, type: "text" },
  { key: "shotType", labelKey: "shotType", width: "60px", editable: true, type: "select" },
  { key: "cameraWork", labelKey: "cameraWork", width: "1fr", editable: true, type: "textarea" },
  {
    key: "soundEffect",
    labelKey: "soundEffect",
    width: "1fr",
    editable: true,
    type: "textarea",
  },
  { key: "dialogue", labelKey: "dialogue", width: "1fr", editable: true, type: "textarea" },
  { key: "scene", labelKey: "scene", width: "1.5fr", editable: true, type: "textarea" },
];

const ORDER_COL_WIDTH = "36px";

interface EditingCell {
  rowIndex: number;
  column: keyof StoryboardRow;
}

export function StoryboardTableComponent({ shape }: { shape: TLStoryboardTableShape }) {
  const editor = useEditor();
  const isReadonly = useReadonly();
  const { t } = useTranslation("canvas");
  const { w, h, title, rows } = shape.props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null);

  // Let wheel reach tldraw unless the table can consume it as internal scroll.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      handleEmbeddedCanvasWheel(el, e, { interactive: true });
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  const updateRow = useCallback(
    (rowIndex: number, key: keyof StoryboardRow, value: string) => {
      if (isReadonly) return;
      const normalizedValue = key === "shotType" ? normalizeStoryboardShotType(value) : value;
      const updated = rows.map((row, i) =>
        i === rowIndex ? { ...row, [key]: normalizedValue } : row,
      );
      editor.updateShape<TLStoryboardTableShape>({
        id: shape.id,
        type: shape.type,
        props: { rows: updated },
      });
    },
    [editor, isReadonly, shape.id, shape.type, rows],
  );

  useEffect(() => {
    if (isReadonly) setEditingCell(null);
  }, [isReadonly]);

  const gridTemplateCols = `${ORDER_COL_WIDTH} ${COLUMNS.map((c) => c.width).join(" ")}`;

  return (
    <ShapeContainer
      shapeId={shape.id}
      shapeType={shape.type}
      icon={<FilmStripIcon className="h-3.5 w-3.5 text-amber-500" />}
      title={title}
      titlePlaceholder={t("storyboardTable.untitled")}
      width={w}
      height={h}
      className="bg-surface"
    >
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Header row */}
        <div
          className="grid shrink-0 border-b border-border text-[10px] font-semibold text-muted-foreground"
          style={{ gridTemplateColumns: gridTemplateCols }}
        >
          <div className="flex items-center justify-center border-r border-border px-1 py-1.5">
            #
          </div>
          {COLUMNS.map((col) => (
            <div
              key={col.key}
              className="flex items-center border-r border-border px-2 py-1.5 last:border-r-0"
            >
              {t(`storyboardTable.columns.${col.labelKey}`)}
            </div>
          ))}
        </div>

        {/* Scrollable body */}
        <InteractiveZone className="min-h-0 flex-1">
          <div ref={scrollRef} className="h-full overflow-y-auto overscroll-contain">
            {rows.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                {t("storyboardTable.empty")}
              </div>
            ) : (
              rows.map((row, rowIndex) => (
                <div
                  key={row.id}
                  className="grid border-b border-border last:border-b-0 hover:bg-accent/50"
                  style={{ gridTemplateColumns: gridTemplateCols }}
                >
                  {/* Order number */}
                  <div className="flex items-start justify-center border-r border-border px-1 py-1.5 text-[10px] font-bold text-foreground">
                    {rowIndex + 1}
                  </div>

                  {/* Data cells */}
                  {COLUMNS.map((col) => (
                    <TableCell
                      key={col.key}
                      value={row[col.key]}
                      column={col}
                      canEdit={!isReadonly && col.editable}
                      isEditing={
                        editingCell?.rowIndex === rowIndex && editingCell?.column === col.key
                      }
                      shotTypeOptions={STORYBOARD_SHOT_TYPE_OPTIONS}
                      onStartEdit={() => setEditingCell({ rowIndex, column: col.key })}
                      onEndEdit={(value) => {
                        updateRow(rowIndex, col.key, value);
                        setEditingCell(null);
                      }}
                      onCancel={() => setEditingCell(null)}
                    />
                  ))}
                </div>
              ))
            )}
          </div>
        </InteractiveZone>

        {/* Footer */}
        <div className="shrink-0 border-t border-border px-3 py-1">
          <span className="text-[10px] text-muted-foreground">
            {t("storyboardTable.totalCount", { count: rows.length })}
          </span>
        </div>
      </div>
    </ShapeContainer>
  );
}

// --- TableIcon Cell ---

function TableCell({
  value,
  column,
  canEdit,
  isEditing,
  shotTypeOptions,
  onStartEdit,
  onEndEdit,
  onCancel,
}: {
  value: string;
  column: Column;
  canEdit: boolean;
  isEditing: boolean;
  shotTypeOptions: typeof STORYBOARD_SHOT_TYPE_OPTIONS;
  onStartEdit: () => void;
  onEndEdit: (value: string) => void;
  onCancel: () => void;
}) {
  const [localValue, setLocalValue] = useState(value);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(null);
  const { t } = useTranslation("canvas");

  useEffect(() => {
    if (isEditing) {
      setLocalValue(value);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        if (inputRef.current instanceof HTMLInputElement) {
          inputRef.current.select();
        }
      });
    }
  }, [isEditing, value]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onEndEdit(localValue);
    }
    if (e.key === "Escape") {
      onCancel();
    }
  };

  const displayValue =
    column.key === "shotType"
      ? getStoryboardShotTypeLabelKey(value)
        ? t(`storyboardTable.shotTypes.${getStoryboardShotTypeLabelKey(value)}`)
        : value
      : value;

  if (isEditing) {
    if (column.type === "select") {
      return (
        <div className="border-r border-border last:border-r-0">
          <select
            ref={inputRef as React.RefObject<HTMLSelectElement>}
            value={normalizeStoryboardShotType(localValue)}
            onChange={(e) => {
              onEndEdit(e.target.value);
            }}
            onBlur={() => onEndEdit(localValue)}
            onKeyDown={handleKeyDown}
            className="h-full w-full bg-background px-2 py-1 text-[10px] text-foreground outline-hidden"
          >
            {shotTypeOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(`storyboardTable.shotTypes.${opt.labelKey}`)}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (column.type === "textarea") {
      return (
        <div className="border-r border-border last:border-r-0">
          <textarea
            ref={inputRef as React.RefObject<HTMLTextAreaElement>}
            value={localValue}
            onChange={(e) => setLocalValue(e.target.value)}
            onBlur={() => onEndEdit(localValue)}
            onKeyDown={handleKeyDown}
            rows={3}
            className="h-full w-full resize-none bg-background px-2 py-1 text-[10px] leading-relaxed text-foreground outline-hidden"
          />
        </div>
      );
    }

    return (
      <div className="border-r border-border last:border-r-0">
        <input
          ref={inputRef as React.RefObject<HTMLInputElement>}
          type="text"
          value={localValue}
          onChange={(e) => setLocalValue(e.target.value)}
          onBlur={() => onEndEdit(localValue)}
          onKeyDown={handleKeyDown}
          className="h-full w-full bg-background px-2 py-1 text-[10px] text-foreground outline-hidden"
        />
      </div>
    );
  }

  return (
    <div
      className={`${canEdit ? "cursor-text" : ""} border-r border-border px-2 py-1.5 last:border-r-0`}
      onDoubleClick={canEdit ? onStartEdit : undefined}
    >
      <span className="line-clamp-3 text-[10px] leading-relaxed text-foreground">
        {displayValue || <span className="text-muted-foreground">-</span>}
      </span>
    </div>
  );
}
