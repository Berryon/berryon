import { useCallback, useEffect, useRef, useState } from "react";
import { loadSnapshot, type TLAssetId, useEditor } from "tldraw";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { requestCanvasSave } from "@/lib/canvas-events";
import { migrateVideoShapes } from "@/lib/canvas-migration";
import { clearCanvasSelection } from "@/lib/canvas-selection";
import { removeTypographyShapesFromSnapshot } from "@/lib/canvas-snapshot-migration";
import type { ImageMeta } from "@/lib/image-assets";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";

export function isValidSnapshot(data: unknown): data is { document: unknown } {
  return (
    data !== null &&
    typeof data === "object" &&
    "document" in data &&
    data.document !== null &&
    typeof data.document === "object"
  );
}

function CanvasEventHandler() {
  const editor = useEditor();
  const { cancelUpload } = useAIStore();
  useKeyboardShortcuts(editor);

  useEffect(() => {
    const unsubscribe = editor.store.listen(
      (entry) => {
        for (const record of Object.values(entry.changes.removed)) {
          if (record.typeName === "shape" && "meta" in record) {
            const meta = record.meta as unknown as ImageMeta;
            if (meta?.source === "uploading" && meta.uploadTaskId) {
              cancelUpload(meta.uploadTaskId);
            }
          }
        }
      },
      { source: "user", scope: "document" },
    );
    return unsubscribe;
  }, [editor, cancelUpload]);

  useEffect(() => {
    function syncSelection() {
      const ids = editor.getSelectedShapeIds();
      if (ids.length === 0) {
        useAgentStore.getState().setSelectedShapeInfo(null);
        return;
      }
      const items: import("@/stores/use-agent-store").SelectedShapeItem[] = [];
      for (const id of ids) {
        const shape = editor.getShape(id);
        if (!shape) continue;
        const item: import("@/stores/use-agent-store").SelectedShapeItem = {
          id: shape.id,
          type: shape.type,
          label: shape.type,
        };
        if (shape.type === "image" || shape.type === "video") {
          const assetId = (shape.props as { assetId?: string }).assetId;
          if (assetId) {
            const asset = editor.getAsset(assetId as TLAssetId);
            if (asset && "props" in asset) {
              item.thumbnailUrl = (asset.props as { src?: string }).src ?? undefined;
            }
          }
          const meta = shape.meta as ImageMeta | undefined;
          if (meta?.name) {
            item.label = meta.name;
          }
        } else if (shape.type === "storyboard-table") {
          const props = shape.props as { characters?: Array<{ thumbnailUrl?: string }> };
          item.thumbnailUrl = props.characters?.[0]?.thumbnailUrl ?? undefined;
        }
        items.push(item);
      }
      useAgentStore.getState().setSelectedShapeInfo({ count: ids.length, items });
    }
    syncSelection();
    const unsub = editor.store.listen(syncSelection, { source: "user", scope: "session" });
    return unsub;
  }, [editor]);

  return null;
}

export function CanvasInner({
  canvasData,
  onStarterSeedReady,
}: {
  canvasData?: unknown;
  onStarterSeedReady: () => void;
}) {
  const editor = useEditor();
  const hasLoadedRef = useRef(false);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const hasMarkedStarterReadyRef = useRef(false);

  const markStarterSeedReady = useCallback(() => {
    if (hasMarkedStarterReadyRef.current) return;
    hasMarkedStarterReadyRef.current = true;
    onStarterSeedReady();
  }, [onStarterSeedReady]);

  useEffect(() => {
    if (hasLoadedRef.current) {
      markStarterSeedReady();
      return;
    }

    if (!isValidSnapshot(canvasData)) {
      hasLoadedRef.current = true;
      markStarterSeedReady();
      return;
    }

    try {
      const { snapshot, removedCount } = removeTypographyShapesFromSnapshot(canvasData);
      loadSnapshot(editor.store, snapshot as Parameters<typeof loadSnapshot>[1]);
      hasLoadedRef.current = true;
      migrateVideoShapes(editor);
      if (removedCount > 0) requestAnimationFrame(() => requestCanvasSave());
      clearCanvasSelection(editor);
      useAgentStore.getState().setSelectedShapeInfo(null);
      // @ts-expect-error -- history.clear() is protected in tldraw types but needed here
      editor.history.clear();
    } catch (e) {
      console.error("Failed to load canvas data:", e);
      setLoadError(e instanceof Error ? e : new Error("Failed to load canvas data"));
      return;
    }

    markStarterSeedReady();
  }, [editor, canvasData, markStarterSeedReady]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
      const modifier = isMac ? e.metaKey : e.ctrlKey;
      if (modifier && e.key === "s") {
        e.preventDefault();
        requestCanvasSave();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  if (loadError) throw loadError;
  return <CanvasEventHandler />;
}
