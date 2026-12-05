import { FilmStripIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { stopEventPropagation, useEditor, useReadonly } from "tldraw";
import { handleEmbeddedCanvasWheel } from "@/lib/canvas-embedded-wheel";
import { requestCanvasSave } from "@/lib/canvas-events";
import { isComposingKey } from "@/lib/ime-keyboard";
import {
  getStoryboardShotTypeLabelKey,
  normalizeStoryboardShotType,
  STORYBOARD_SHOT_TYPE_OPTIONS,
} from "@/lib/shapes/storyboard-table/storyboard-shot-types";
import type {
  StoryboardRow,
  TLStoryboardTableShape,
} from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { ShapeContainer } from "../shape-container";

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
const arrowOffsets: Partial<Record<string, readonly [number, number]>> = {
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
};

interface EditingCell {
  rowId: string;
  column: keyof StoryboardRow;
}

export function StoryboardTableComponent({ shape }: { shape: TLStoryboardTableShape }) {
  const editor = useEditor();
  const isReadonly = useReadonly();
  const { t } = useTranslation("canvas");
  const { w, h, title, rows } = shape.props;
  const scrollRef = useRef<HTMLTableSectionElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const tabStop = Math.min(activeIndex, rows.length * COLUMNS.length - 1);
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
      if (normalizedValue === rows[rowIndex]?.[key]) return;
      const updated = rows.map((row, i) =>
        i === rowIndex ? { ...row, [key]: normalizedValue } : row,
      );
      editor.updateShape<TLStoryboardTableShape>({
        id: shape.id,
        type: shape.type,
        props: { rows: updated },
      });
      requestCanvasSave();
    },
    [editor, isReadonly, shape.id, shape.type, rows],
  );

  useEffect(() => {
    if (isReadonly) setEditingCell(null);
  }, [isReadonly]);

  function moveFocus(rowIndex: number, columnIndex: number, key: string) {
    const offset = arrowOffsets[key];
    if (!offset) return false;
    const row = rowIndex + offset[0];
    const column = columnIndex + offset[1];
    if (!rows[row] || !COLUMNS[column]) return false;
    const index = row * COLUMNS.length + column;
    const target = scrollRef.current?.querySelector<HTMLElement>(`[data-cell-index="${index}"]`);
    if (!target) return false;
    target.focus();
    return true;
  }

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
      <table
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: this editable table provides arrow-key navigation between cells.
        role="grid"
        aria-label={title || t("storyboardTable.untitled")}
        aria-readonly={isReadonly}
        className="flex min-h-0 flex-1 flex-col"
      >
        {/* Header row */}
        <thead className="block shrink-0">
          <tr
            className="grid border-b border-border text-[10px] font-semibold text-muted-foreground"
            style={{ gridTemplateColumns: gridTemplateCols }}
          >
            <th
              scope="col"
              className="flex items-center justify-center border-r border-border px-1 py-1.5"
            >
              #
            </th>
            {COLUMNS.map((col) => (
              <th
                key={col.key}
                scope="col"
                className="flex items-center border-r border-border px-2 py-1.5 last:border-r-0"
              >
                {t(`storyboardTable.columns.${col.labelKey}`)}
              </th>
            ))}
          </tr>
        </thead>

        <tbody
          ref={scrollRef}
          className="block min-h-0 flex-1 overflow-y-auto overscroll-contain"
          data-interactive-zone=""
          onPointerDown={stopEventPropagation}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {rows.length === 0 ? (
            <tr className="flex h-full items-center justify-center text-xs text-muted-foreground">
              <td colSpan={COLUMNS.length + 1}>{t("storyboardTable.empty")}</td>
            </tr>
          ) : (
            rows.map((row, rowIndex) => (
              <tr
                key={row.id}
                className="grid border-b border-border last:border-b-0 hover:bg-accent/50"
                style={{ gridTemplateColumns: gridTemplateCols }}
              >
                {/* Order number */}
                <th
                  scope="row"
                  className="flex items-start justify-center border-r border-border px-1 py-1.5 text-[10px] font-bold text-foreground"
                >
                  {rowIndex + 1}
                </th>

                {/* Data cells */}
                {COLUMNS.map((col, columnIndex) => (
                  <TableCell
                    key={col.key}
                    value={row[col.key]}
                    column={col}
                    canEdit={!isReadonly && col.editable}
                    cellIndex={rowIndex * COLUMNS.length + columnIndex}
                    tabStop={tabStop}
                    onFocusCell={setActiveIndex}
                    onMove={(key) => moveFocus(rowIndex, columnIndex, key)}
                    isEditing={editingCell?.rowId === row.id && editingCell?.column === col.key}
                    shotTypeOptions={STORYBOARD_SHOT_TYPE_OPTIONS}
                    onStartEdit={() => setEditingCell({ rowId: row.id, column: col.key })}
                    onEndEdit={(value) => {
                      updateRow(rowIndex, col.key, value);
                      setEditingCell(null);
                    }}
                    onCancel={() => setEditingCell(null)}
                  />
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* Footer */}
      <div className="shrink-0 border-t border-border px-3 py-1">
        <span className="text-[10px] text-muted-foreground">
          {t("storyboardTable.totalCount", { count: rows.length })}
        </span>
      </div>
    </ShapeContainer>
  );
}

// --- TableIcon Cell ---

function TableCell({
  value,
  column,
  canEdit,
  cellIndex,
  tabStop,
  onFocusCell,
  onMove,
  isEditing,
  shotTypeOptions,
  onStartEdit,
  onEndEdit,
  onCancel,
}: {
  value: string;
  column: Column;
  canEdit: boolean;
  cellIndex: number;
  tabStop: number;
  onFocusCell: (index: number) => void;
  onMove: (key: string) => boolean;
  isEditing: boolean;
  shotTypeOptions: typeof STORYBOARD_SHOT_TYPE_OPTIONS;
  onStartEdit: () => void;
  onEndEdit: (value: string) => void;
  onCancel: () => void;
}) {
  const cellRef = useRef<HTMLTableCellElement>(null);
  const restoreFocus = useRef(false);
  const [localValue, setLocalValue] = useState(value);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(null);
  const { t } = useTranslation("canvas");

  useEffect(() => {
    if (isEditing) {
      setLocalValue(value);
      inputRef.current?.focus();
      if (inputRef.current instanceof HTMLInputElement) inputRef.current.select();
    } else if (restoreFocus.current) {
      restoreFocus.current = false;
      cellRef.current?.focus();
    }
  }, [isEditing, value]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (isComposingKey(e.nativeEvent)) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      restoreFocus.current = true;
      onEndEdit(localValue);
    }
    if (e.key === "Escape") {
      e.preventDefault();
      restoreFocus.current = true;
      onCancel();
    }
  };

  const displayValue =
    column.key === "shotType"
      ? getStoryboardShotTypeLabelKey(value)
        ? t(`storyboardTable.shotTypes.${getStoryboardShotTypeLabelKey(value)}`)
        : value
      : value;

  const editorLabel = t(`storyboardTable.columns.${column.labelKey}`);
  function renderContent() {
    if (!isEditing) {
      return (
        <span className="line-clamp-3 text-[10px] leading-relaxed text-foreground">
          {displayValue || <span className="text-muted-foreground">-</span>}
        </span>
      );
    }

    if (column.type === "select") {
      return (
        <select
          aria-label={editorLabel}
          ref={inputRef as React.RefObject<HTMLSelectElement>}
          value={normalizeStoryboardShotType(localValue)}
          onChange={(e) => {
            restoreFocus.current = true;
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
      );
    }

    if (column.type === "textarea") {
      return (
        <textarea
          aria-label={editorLabel}
          ref={inputRef as React.RefObject<HTMLTextAreaElement>}
          value={localValue}
          onChange={(e) => setLocalValue(e.target.value)}
          onBlur={() => onEndEdit(localValue)}
          onKeyDown={handleKeyDown}
          rows={3}
          className="h-full w-full resize-none bg-background px-2 py-1 text-[10px] leading-relaxed text-foreground outline-hidden"
        />
      );
    }

    return (
      <input
        aria-label={editorLabel}
        ref={inputRef as React.RefObject<HTMLInputElement>}
        type="text"
        value={localValue}
        onChange={(e) => setLocalValue(e.target.value)}
        onBlur={() => onEndEdit(localValue)}
        onKeyDown={handleKeyDown}
        className="h-full w-full bg-background px-2 py-1 text-[10px] text-foreground outline-hidden"
      />
    );
  }

  const tabIndex = canEdit && cellIndex === tabStop && !isEditing ? 0 : -1;
  return (
    <td
      // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the focused cell opens its editor with Enter or F2.
      role="gridcell"
      ref={cellRef}
      data-cell-index={cellIndex}
      tabIndex={canEdit ? tabIndex : undefined}
      onFocus={() => onFocusCell(cellIndex)}
      className={`border-r border-border last:border-r-0 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring ${isEditing ? "" : "px-2 py-1.5"} ${canEdit ? "cursor-text" : ""}`}
      onDoubleClick={canEdit && !isEditing ? onStartEdit : undefined}
      onKeyDown={(event) => {
        if (
          !canEdit ||
          event.target !== event.currentTarget ||
          event.defaultPrevented ||
          isComposingKey(event.nativeEvent)
        )
          return;
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key === "Enter" || event.key === "F2") {
          event.preventDefault();
          if (!event.repeat) onStartEdit();
        } else if (onMove(event.key)) event.preventDefault();
      }}
    >
      {renderContent()}
    </td>
  );
}
