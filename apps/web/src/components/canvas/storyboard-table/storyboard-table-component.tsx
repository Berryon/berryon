import type {
  StoryboardRow,
  TLStoryboardTableShape,
} from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { FilmStrip } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEditor } from "tldraw";
import { InteractiveZone, ShapeContainer } from "../shape-container";

const SHOT_TYPE_OPTIONS = [
  { value: "", label: "-" },
  { value: "close-up", label: "特写" },
  { value: "medium", label: "中景" },
  { value: "wide", label: "远景" },
  { value: "aerial", label: "航拍" },
  { value: "pov", label: "主观" },
  { value: "over-shoulder", label: "过肩" },
  { value: "极致特写", label: "极致特写" },
  { value: "全景", label: "全景" },
  { value: "近景", label: "近景" },
];

const SHOT_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  SHOT_TYPE_OPTIONS.filter((o) => o.value).map((o) => [o.value, o.label]),
);

interface Column {
  key: keyof StoryboardRow;
  label: string;
  width: string;
  editable: boolean;
  type: "text" | "textarea" | "select";
}

const COLUMNS: Column[] = [
  { key: "name", label: "分镜名称", width: "80px", editable: true, type: "text" },
  { key: "timeRange", label: "时间区间", width: "64px", editable: true, type: "text" },
  { key: "shotType", label: "景别", width: "60px", editable: true, type: "select" },
  { key: "cameraWork", label: "运镜", width: "1fr", editable: true, type: "textarea" },
  { key: "soundEffect", label: "音效", width: "1fr", editable: true, type: "textarea" },
  { key: "dialogue", label: "台词", width: "1fr", editable: true, type: "textarea" },
  { key: "scene", label: "画面", width: "1.5fr", editable: true, type: "textarea" },
];

const ORDER_COL_WIDTH = "36px";

interface EditingCell {
  rowIndex: number;
  column: keyof StoryboardRow;
}

export function StoryboardTableComponent({ shape }: { shape: TLStoryboardTableShape }) {
  const editor = useEditor();
  const { w, h, title, rows } = shape.props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null);

  // Prevent macOS trackpad swipe-back navigation
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > 0) e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  const updateRow = useCallback(
    (rowIndex: number, key: keyof StoryboardRow, value: string) => {
      const updated = rows.map((row, i) =>
        i === rowIndex ? { ...row, [key]: value } : row,
      );
      editor.updateShape<TLStoryboardTableShape>({
        id: shape.id,
        type: shape.type,
        props: { rows: updated },
      });
    },
    [editor, shape.id, shape.type, rows],
  );

  const gridTemplateCols = `${ORDER_COL_WIDTH} ${COLUMNS.map((c) => c.width).join(" ")}`;

  return (
    <ShapeContainer
      shapeId={shape.id}
      shapeType={shape.type}
      icon={<FilmStrip className="h-3.5 w-3.5 text-amber-500" />}
      title={title}
      titlePlaceholder="未命名分镜表"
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
              {col.label}
            </div>
          ))}
        </div>

        {/* Scrollable body */}
        <InteractiveZone className="min-h-0 flex-1">
          <div ref={scrollRef} className="h-full overflow-y-auto">
            {rows.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                暂无分镜数据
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
                      isEditing={
                        editingCell?.rowIndex === rowIndex &&
                        editingCell?.column === col.key
                      }
                      onStartEdit={() =>
                        col.editable && setEditingCell({ rowIndex, column: col.key })
                      }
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
          <span className="text-[10px] text-muted-foreground">共 {rows.length} 个分镜</span>
        </div>
      </div>
    </ShapeContainer>
  );
}

// --- Table Cell ---

function TableCell({
  value,
  column,
  isEditing,
  onStartEdit,
  onEndEdit,
  onCancel,
}: {
  value: string;
  column: Column;
  isEditing: boolean;
  onStartEdit: () => void;
  onEndEdit: (value: string) => void;
  onCancel: () => void;
}) {
  const [localValue, setLocalValue] = useState(value);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(null);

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
    column.key === "shotType" ? (SHOT_TYPE_LABELS[value] ?? value) : value;

  if (isEditing) {
    if (column.type === "select") {
      return (
        <div className="border-r border-border last:border-r-0">
          <select
            ref={inputRef as React.RefObject<HTMLSelectElement>}
            value={localValue}
            onChange={(e) => {
              onEndEdit(e.target.value);
            }}
            onBlur={() => onEndEdit(localValue)}
            onKeyDown={handleKeyDown}
            className="h-full w-full bg-background px-2 py-1 text-[10px] text-foreground outline-none"
          >
            {SHOT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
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
            className="h-full w-full resize-none bg-background px-2 py-1 text-[10px] leading-relaxed text-foreground outline-none"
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
          className="h-full w-full bg-background px-2 py-1 text-[10px] text-foreground outline-none"
        />
      </div>
    );
  }

  return (
    <div
      className="cursor-text border-r border-border px-2 py-1.5 last:border-r-0"
      onDoubleClick={onStartEdit}
    >
      <span className="line-clamp-3 text-[10px] leading-relaxed text-foreground">
        {displayValue || <span className="text-muted-foreground">-</span>}
      </span>
    </div>
  );
}
