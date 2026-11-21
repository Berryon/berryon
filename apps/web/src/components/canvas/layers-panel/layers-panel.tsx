import {
  DndContext,
  type DragMoveEvent,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor, useValue } from "tldraw";
import { Button } from "@/components/ui/button";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  canMoveLayers,
  editableSiblings,
  moveLayers,
  reorderLayers,
  selectionRoots,
  toggleLayerHidden,
} from "@/lib/canvas-layer-actions";
import { selectAndFocusCanvasShape } from "@/lib/canvas-shape-focus";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { PanelHeader, PanelPlaceholder } from "../rail-panel-chrome";
import { VectorLayerPanel } from "../vector-layer-panel";
import { ArtworkExportControls } from "./artwork-export-controls";
import { LayerRow } from "./layer-row";
import { LayerSelectionActions } from "./layer-selection-actions";
import { useLayersList } from "./use-layers-list";

export function LayersPanel({ onClose }: { onClose?: () => void } = {}) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { items, selectedIds } = useLayersList();
  const shapes = useValue("layer export selection", () => editor.getSelectedShapes(), [editor]);
  const [collapsed, setCollapsed] = useState<Set<TLShapeId>>(new Set());
  const [drop, setDropPreview] = useState<{
    id: TLShapeId;
    zone: "above" | "inside" | "below";
  } | null>(null);
  const dropRef = useRef<typeof drop>(null);
  const setDrop = (next: typeof drop) => {
    dropRef.current = next;
    setDropPreview(next);
  };
  const dragging = useRef<TLShapeId[]>([]);
  const [dragName, setDragName] = useState("");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const anchor = useRef<TLShapeId | null>(null);
  const hover = useRef<ReturnType<typeof setTimeout> | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const first = selectedIds.values().next().value;
  useEffect(() => {
    if (!first) return;
    const ancestors = editor.getShapeAncestors(first);
    setCollapsed(
      (previous) => new Set([...previous].filter((id) => !ancestors.some((s) => s.id === id))),
    );
    requestAnimationFrame(() =>
      root.current
        ?.querySelector(`[data-layer-id="${first}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" }),
    );
  }, [editor, first]);
  useEffect(
    () => () => {
      if (hover.current) clearTimeout(hover.current);
    },
    [],
  );
  const visible = items.filter(
    (item) => !editor.getShapeAncestors(item.id).some((s) => collapsed.has(s.id)),
  );
  const ids = [...selectedIds];
  const canOrder = editableSiblings(editor, ids);
  const resetDrag = () => {
    dragging.current = [];
    setDragName("");
    setDrop(null);
    if (hover.current) clearTimeout(hover.current);
  };
  const previewDrop = (event: DragMoveEvent) => {
    const item = items.find((s) => s.id === event.over?.id);
    if (!item || !event.over || !dragging.current.length) {
      setDrop(null);
      return;
    }
    const original = event.activatorEvent as PointerEvent;
    const ratio = (original.clientY + event.delta.y - event.over.rect.top) / event.over.rect.height;
    let zone: "above" | "inside" | "below" = ratio < 0.5 ? "above" : "below";
    if (item.type === "group" && ratio > 0.25 && ratio < 0.75) zone = "inside";
    const parent = zone === "inside" ? item.id : item.parentId;
    if (dragging.current.includes(item.id) || !canMoveLayers(editor, dragging.current, parent)) {
      setDrop(null);
      return;
    }
    if (dropRef.current?.id === item.id && dropRef.current.zone === zone) return;
    if (hover.current) clearTimeout(hover.current);
    setDrop({ id: item.id, zone });
    if (zone === "inside" && collapsed.has(item.id))
      hover.current = setTimeout(
        () =>
          setCollapsed((prev) => {
            const next = new Set(prev);
            next.delete(item.id);
            return next;
          }),
        600,
      );
  };
  const finishDrop = () => {
    const target = dropRef.current;
    const item = items.find((s) => s.id === target?.id);
    if (target && item) {
      const siblings = editor
        .getSortedChildIdsForParent(item.parentId)
        .filter((id) => !dragging.current.includes(id));
      let before: TLShapeId | undefined;
      if (target.zone === "below") before = item.id;
      if (target.zone === "above") before = siblings[siblings.indexOf(item.id) + 1];
      moveLayers(
        editor,
        dragging.current,
        target.zone === "inside" ? item.id : item.parentId,
        before,
      );
    }
    resetDrag();
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={(event) => {
        const id = event.active.id as TLShapeId;
        dragging.current = selectedIds.has(id) ? selectionRoots(editor, ids) : [id];
        setDragName(items.find((s) => s.id === id)?.name ?? "");
      }}
      onDragMove={previewDrop}
      onDragOver={previewDrop}
      onDragEnd={finishDrop}
      onDragCancel={resetDrag}
    >
      <div
        ref={root}
        data-testid="layers-panel"
        className="flex max-h-[min(75dvh,calc(100dvh-220px))] md:max-h-[min(75dvh,calc(100dvh-280px))] min-w-0 flex-col overflow-hidden overscroll-contain"
        onWheel={(e) => {
          if (Math.abs(e.deltaX) > 0) e.preventDefault();
          e.stopPropagation();
        }}
      >
        <PanelHeader title={t("rail.layers")} onClose={onClose ?? (() => {})} />
        <div className="min-h-0 min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain px-1 pb-1 [scrollbar-gutter:stable]">
          {first && (
            <div className="flex items-center justify-between gap-2 px-1 pb-2 text-xs text-muted-foreground">
              <span className="truncate">
                {editor
                  .getShapeAncestors(first)
                  .reverse()
                  .map((s) => items.find((item) => item.id === s.id)?.name)
                  .filter(Boolean)
                  .join(" / ") || t("layers.page")}
              </span>
              <button
                type="button"
                className="shrink-0 rounded px-1 py-1 text-[11px] hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                onClick={() => selectAndFocusCanvasShape(editor, first)}
              >
                {t("layers.locate")}
              </button>
            </div>
          )}
          {shapes.length === 1 && shapes[0].type === "vector-box" && (
            <details
              key={shapes[0].id}
              className="mb-3"
              onKeyDown={(event) => event.stopPropagation()}
            >
              <summary className="cursor-pointer rounded px-1 py-2 text-xs font-medium focus-visible:ring-1">
                {t("vectorLayer.style")}
              </summary>
              <VectorLayerPanel />
            </details>
          )}
          <fieldset
            className="mb-3 grid min-w-0 grid-cols-4 gap-1 rounded-[8px] border border-border/60 bg-background/40 p-1"
            aria-label={t("contextMenu.layer")}
          >
            {(["front", "forward", "backward", "back"] as const).map((action) => (
              <Button
                key={action}
                variant="ghost"
                size="sm"
                className="h-8 min-w-0 rounded-[6px] px-1 text-[11px] disabled:opacity-35"
                title={t(`layers.${action}`)}
                aria-label={t(`layers.${action}`)}
                disabled={!canOrder}
                onClick={() => reorderLayers(editor, action)}
              >
                <span>
                  {t(
                    `layers.${({ front: "front", forward: "up", backward: "down", back: "back" } as const)[action]}`,
                  )}
                </span>
              </Button>
            ))}
          </fieldset>
          {items.length === 0 ? (
            <PanelPlaceholder
              title={t("rail.placeholders.layers")}
              description={t("rail.placeholders.layersDesc")}
            />
          ) : (
            <div
              role="tree"
              aria-label={t("rail.layers")}
              aria-multiselectable
              className="min-w-0 space-y-0.5"
            >
              {visible.map((item) => (
                <LayerRow
                  key={item.id}
                  item={item}
                  active={selectedIds.has(item.id)}
                  collapsed={collapsed.has(item.id)}
                  drop={drop?.id === item.id ? drop.zone : undefined}
                  onSelect={(e) => {
                    let next = [item.id];
                    if (e.metaKey || e.ctrlKey)
                      next = selectedIds.has(item.id)
                        ? ids.filter((id) => id !== item.id)
                        : [...ids, item.id];
                    else if (e.shiftKey && anchor.current) {
                      const start = visible.findIndex((s) => s.id === anchor.current);
                      const end = visible.findIndex((s) => s.id === item.id);
                      if (start >= 0 && visible[start].parentId === item.parentId)
                        next = visible
                          .slice(Math.min(start, end), Math.max(start, end) + 1)
                          .filter((s) => s.parentId === item.parentId)
                          .map((s) => s.id);
                    }
                    anchor.current = item.id;
                    editor.setSelectedShapes(selectionRoots(editor, next));
                  }}
                  onToggle={() =>
                    setCollapsed((prev) => {
                      const next = new Set(prev);
                      if (next.has(item.id)) next.delete(item.id);
                      else next.add(item.id);
                      return next;
                    })
                  }
                  onHidden={() => toggleLayerHidden(editor, item.id)}
                  onLock={() => {
                    const s = editor.getShape(item.id);
                    if (!s || item.ancestorLocked) return;
                    editor.markHistoryStoppingPoint();
                    editor.run(
                      () => editor.updateShape({ id: s.id, type: s.type, isLocked: !s.isLocked }),
                      { ignoreShapeLock: true },
                    );
                    requestCanvasSave();
                  }}
                  onRename={(name) => {
                    const s = editor.getShape(item.id);
                    if (!s || editor.isShapeOrAncestorLocked(s)) return;
                    editor.markHistoryStoppingPoint();
                    editor.updateShape({
                      id: s.id,
                      type: s.type,
                      meta: sanitizeSerializableMeta({ ...s.meta, name: name.trim() }),
                    });
                    requestCanvasSave();
                  }}
                />
              ))}
            </div>
          )}
          <LayerSelectionActions />
        </div>
        <ArtworkExportControls shapes={shapes} />
      </div>
      <DragOverlay dropAnimation={null}>
        {dragName ? (
          <div className="pointer-events-none max-w-60 truncate rounded border border-border bg-popover px-3 py-2 text-sm text-foreground shadow-lg">
            {dragName}
            {dragging.current.length > 1 ? ` × ${dragging.current.length}` : ""}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
