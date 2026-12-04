import { type MutableRefObject, useCallback, useEffect, useRef, useState } from "react";
import { loadSnapshot, useEditor } from "tldraw";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { requestCanvasSave } from "@/lib/canvas-events";
import { migrateVideoShapes } from "@/lib/canvas-migration";
import { clearCanvasSelection } from "@/lib/canvas-selection";
import { observeCanvasSelectionInfo } from "@/lib/canvas-selection-info";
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
  const cancelUpload = useAIStore((s) => s.cancelUpload);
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
    return observeCanvasSelectionInfo(editor, useAgentStore.getState().setSelectedShapeInfo);
  }, [editor]);

  return null;
}

export function CanvasInner({
  canvasData,
  canvasRevision,
  isRevalidatingCache = false,
  appliedRevisionRef: externalAppliedRevisionRef,
  canApplyRemoteRevision,
  onSnapshotApplied,
  onStarterSeedReady,
}: {
  canvasData?: unknown;
  canvasRevision?: number;
  isRevalidatingCache?: boolean;
  appliedRevisionRef?: MutableRefObject<number | null>;
  canApplyRemoteRevision?: () => boolean;
  onSnapshotApplied?: (revision: number | null, forceFullSave?: boolean) => void;
  onStarterSeedReady: () => void;
}) {
  const editor = useEditor();
  const hasLoadedRef = useRef(false);
  const localAppliedRevisionRef = useRef<number | null>(null);
  const appliedRevisionRef = externalAppliedRevisionRef ?? localAppliedRevisionRef;
  const [loadError, setLoadError] = useState<Error | null>(null);
  const hasMarkedStarterReadyRef = useRef(false);

  const markStarterSeedReady = useCallback(() => {
    if (hasMarkedStarterReadyRef.current) return;
    hasMarkedStarterReadyRef.current = true;
    onStarterSeedReady();
  }, [onStarterSeedReady]);

  useEffect(() => {
    const runAsRemote = (fn: () => void) => {
      if (typeof editor.store.mergeRemoteChanges === "function") {
        editor.store.mergeRemoteChanges(fn);
      } else {
        fn();
      }
    };

    if (hasLoadedRef.current) {
      // Only reconcile when the server reports a strictly newer revision than what
      // this editor already loaded or saved, and the local editor has no dirty edits.
      const hasNewerServerRevision =
        !isRevalidatingCache &&
        typeof canvasRevision === "number" &&
        (appliedRevisionRef.current === null || canvasRevision > appliedRevisionRef.current) &&
        isValidSnapshot(canvasData) &&
        (!canApplyRemoteRevision || canApplyRemoteRevision());

      if (hasNewerServerRevision) {
        try {
          const { snapshot, removedCount } = removeTypographyShapesFromSnapshot(canvasData);
          runAsRemote(() => {
            loadSnapshot(editor.store, snapshot as Parameters<typeof loadSnapshot>[1]);
            migrateVideoShapes(editor);
          });
          appliedRevisionRef.current = canvasRevision;
          onSnapshotApplied?.(canvasRevision, removedCount > 0);
          if (removedCount > 0) requestAnimationFrame(() => requestCanvasSave());
        } catch (e) {
          console.error("Failed to reconcile newer server canvas snapshot:", e);
        }
      }
      // Unlock only after authoritative reconciliation completes so cached previews
      // can never be edited before server state is applied.
      editor.updateInstanceState?.({ isReadonly: isRevalidatingCache });
      markStarterSeedReady();
      return;
    }

    editor.updateInstanceState?.({ isReadonly: isRevalidatingCache });

    if (!isValidSnapshot(canvasData)) {
      hasLoadedRef.current = true;
      const rev = typeof canvasRevision === "number" ? canvasRevision : null;
      appliedRevisionRef.current = rev;
      // Non-tldraw/empty initial canvasData (e.g. `[]`) must save as a full snapshot first.
      onSnapshotApplied?.(rev, true);
      markStarterSeedReady();
      return;
    }

    try {
      const { snapshot, removedCount } = removeTypographyShapesFromSnapshot(canvasData);
      // Wrap initial snapshot hydration in mergeRemoteChanges so @tldraw/store tags all
      // changes as source:"remote" even across its async throttleToNextFrame flush —
      // preventing initial loads from marking dirty, scheduling autosave, or polluting delta.
      runAsRemote(() => {
        loadSnapshot(editor.store, snapshot as Parameters<typeof loadSnapshot>[1]);
        migrateVideoShapes(editor);
      });
      hasLoadedRef.current = true;
      const rev = typeof canvasRevision === "number" ? canvasRevision : null;
      appliedRevisionRef.current = rev;
      clearCanvasSelection(editor);
      useAgentStore.getState().setSelectedShapeInfo(null);
      // @ts-expect-error -- history.clear() is protected in tldraw types but needed here
      editor.history.clear();
      onSnapshotApplied?.(rev, removedCount > 0);
      if (removedCount > 0 && !isRevalidatingCache) {
        requestAnimationFrame(() => requestCanvasSave());
      }
    } catch (e) {
      console.error("Failed to load canvas data:", e);
      setLoadError(e instanceof Error ? e : new Error("Failed to load canvas data"));
      return;
    }

    markStarterSeedReady();
  }, [
    editor,
    canvasData,
    canvasRevision,
    isRevalidatingCache,
    appliedRevisionRef,
    canApplyRemoteRevision,
    onSnapshotApplied,
    markStarterSeedReady,
  ]);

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
