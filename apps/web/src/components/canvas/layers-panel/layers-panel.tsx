/**
 * Layers panel — read-only list of canvas shapes in z-order. Click a row to
 * select the shape; double-click to pan to it. Selection on the canvas
 * highlights the matching row and scrolls it into view.
 *
 * The panel is rendered inside the rail-toolbar's existing card shell (Task 3
 * wires it in); this component renders only the panel contents (title + list
 * / empty state), not the outer popover chrome.
 */

import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor } from "tldraw";
import { LayerRow } from "./layer-row";
import { useLayersList } from "./use-layers-list";

// Clamp the double-click target zoom around the user's current zoom so the
// gesture pans but does not feel like a reset. Matches the spec.
const FOCUS_ZOOM_MIN = 0.5;
const FOCUS_ZOOM_MAX = 1.5;
const FOCUS_ANIMATION_MS = 220;

function EmptyState({ title, description }: { title: string; description: string }) {
  // Inlined variant of the rail-toolbar PanelPlaceholder — kept local on
  // purpose to avoid touching canvas-rail-toolbar.tsx in this task.
  return (
    <div className="rounded-[10px] bg-muted/40 px-3 py-3">
      <div className="text-[14px] font-semibold text-foreground">{title}</div>
      <div className="mt-1 text-[11px] leading-4 text-muted-foreground">{description}</div>
    </div>
  );
}

export function LayersPanel() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { items, selectedIds } = useLayersList();

  // Stable registry of row DOM nodes for auto-scroll-into-view. A ref map,
  // not state — registering a row must never trigger a re-render.
  const rowElementsRef = useRef<Map<TLShapeId, HTMLDivElement>>(new Map());

  // Cache per-id ref callbacks so each `LayerRow` keeps receiving the same
  // function reference across renders. This is load-bearing: `React.memo` on
  // `LayerRow` compares `rowRef` by identity, so a fresh closure per render
  // would defeat the memoization.
  const rowRefCallbacksRef = useRef<Map<TLShapeId, (el: HTMLDivElement | null) => void>>(new Map());

  const getRegisterRow = useCallback((id: TLShapeId) => {
    const cache = rowRefCallbacksRef.current;
    const existing = cache.get(id);
    if (existing) return existing;
    const cb = (el: HTMLDivElement | null) => {
      const map = rowElementsRef.current;
      if (el) {
        map.set(id, el);
      } else {
        map.delete(id);
      }
    };
    cache.set(id, cb);
    return cb;
  }, []);

  const handleSelect = useCallback(
    (id: TLShapeId) => {
      const current = editor.getSelectedShapeIds();
      if (current.length === 1 && current[0] === id) return;
      editor.select(id);
    },
    [editor],
  );

  const handleFocus = useCallback(
    (id: TLShapeId) => {
      editor.run(() => {
        editor.select(id);
        const bounds = editor.getShapePageBounds(id);
        if (!bounds) return;
        const currentZoom = editor.getZoomLevel();
        const targetZoom = Math.min(FOCUS_ZOOM_MAX, Math.max(FOCUS_ZOOM_MIN, currentZoom));
        editor.zoomToBounds(bounds, {
          targetZoom,
          animation: { duration: FOCUS_ANIMATION_MS },
        });
      });
    },
    [editor],
  );

  // Toggle shape.opacity between 0 (hidden) and 1 (visible). Read-modify-write
  // from the authoritative editor state, not the panel's cached LayerItem, so
  // we can't get out of sync with a stale value.
  const handleToggleHidden = useCallback(
    (id: TLShapeId) => {
      const shape = editor.getShape(id);
      if (!shape) return;
      editor.updateShape({
        id,
        type: shape.type,
        opacity: shape.opacity === 0 ? 1 : 0,
      });
    },
    [editor],
  );

  const handleToggleLocked = useCallback(
    (id: TLShapeId) => {
      const shape = editor.getShape(id);
      if (!shape) return;
      editor.updateShape({
        id,
        type: shape.type,
        isLocked: !shape.isLocked,
      });
    },
    [editor],
  );

  // Primitive dep: the first selected id (or null). Using a string avoids
  // re-running the effect for identity-only changes of the Set.
  const firstSelectedId: TLShapeId | null = selectedIds.values().next().value ?? null;

  // The only legitimate useEffect in this file: scroll the selected row into
  // view whenever the first-selected id changes. Does not mirror state.
  useEffect(() => {
    if (!firstSelectedId) return;
    const el = rowElementsRef.current.get(firstSelectedId);
    if (!el) return;
    el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [firstSelectedId]);

  const isEmpty = items.length === 0;

  return (
    <div
      // Prevent macOS trackpad horizontal swipes from triggering browser
      // history navigation when the user scrolls inside the panel. Matches the
      // `overscroll-behavior: contain` + horizontal-wheel guard convention.
      onWheel={(event) => {
        if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
          event.preventDefault();
        }
      }}
      style={{ overscrollBehavior: "contain" }}
      className="flex max-h-[60vh] flex-col"
    >
      <div className="mb-2 px-1 text-[13px] font-semibold text-foreground">{t("rail.layers")}</div>
      {isEmpty ? (
        <EmptyState
          title={t("rail.placeholders.layers")}
          description={t("rail.placeholders.layersDesc")}
        />
      ) : (
        <div className="flex flex-col gap-0.5 overflow-y-auto">
          {items.map((item) => (
            <LayerRow
              key={item.id}
              item={item}
              isActive={selectedIds.has(item.id)}
              onSelect={handleSelect}
              onFocus={handleFocus}
              onToggleHidden={handleToggleHidden}
              onToggleLocked={handleToggleLocked}
              rowRef={getRegisterRow(item.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
