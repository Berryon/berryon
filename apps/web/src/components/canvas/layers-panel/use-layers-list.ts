/**
 * Hook that subscribes to the tldraw editor and produces the data the layers
 * panel needs to render: a `LayerItem[]` and a `Set<TLShapeId>` of selected
 * shapes.
 *
 * Design rules (enforced by task spec):
 * - No `useEffect` / `useState` mirrors of editor state. The editor is the
 *   source of truth; `useValue` reads from it directly.
 * - Two separate `useValue` calls so selection changes do not force the item
 *   list to be rebuilt.
 * - Reuse cached `LayerItem` objects when every field matches the previous
 *   value so `React.memo` rows can skip re-render.
 */

import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor, useValue } from "tldraw";
import { buildLayerItems, type LayerItem } from "./layer-item-utils";

interface UseLayersListResult {
  items: LayerItem[];
  selectedIds: Set<TLShapeId>;
}

/** Shallow per-field equality on `LayerItem` — all fields are primitives or null. */
function isSameItem(a: LayerItem, b: LayerItem): boolean {
  return (
    a.id === b.id &&
    a.parentId === b.parentId &&
    a.depth === b.depth &&
    a.ancestorHidden === b.ancestorHidden &&
    a.ancestorLocked === b.ancestorLocked &&
    a.type === b.type &&
    a.name === b.name &&
    a.thumbnailUrl === b.thumbnailUrl &&
    a.isHidden === b.isHidden &&
    a.isLocked === b.isLocked
  );
}

export function useLayersList(): UseLayersListResult {
  const editor = useEditor();
  const { t } = useTranslation("canvas");

  // Cache: previous LayerItem keyed by shape id. Reused when the new item
  // computes identical fields so row components stay stable.
  const cacheRef = useRef<Map<TLShapeId, LayerItem>>(new Map());

  const items = useValue("layers-panel items", () => {
    const next = buildLayerItems(editor, t);
    const cache = cacheRef.current;
    const nextCache = new Map<TLShapeId, LayerItem>();
    const stable: LayerItem[] = new Array(next.length);

    for (let i = 0; i < next.length; i++) {
      const fresh = next[i];
      const prev = cache.get(fresh.id);
      const reuse = prev && isSameItem(prev, fresh) ? prev : fresh;
      stable[i] = reuse;
      nextCache.set(fresh.id, reuse);
    }

    cacheRef.current = nextCache;
    return stable;
  }, [editor, t]);

  const selectedIds = useValue(
    "layers-panel selection",
    () => new Set<TLShapeId>(editor.getSelectedShapeIds()),
    [editor],
  );

  return { items, selectedIds };
}
