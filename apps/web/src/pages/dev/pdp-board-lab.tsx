import { ArrowCounterClockwise, Layout, Trash } from "@phosphor-icons/react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type Editor, type TLShapeId, Tldraw } from "tldraw";
import "tldraw/tldraw.css";
import { canvasAssetUrls, canvasShapeUtils } from "@/components/canvas/tldraw-config";
import { LoadingScreen } from "@/components/loading-screen";
import { Button } from "@/components/ui/button";
import { applyPdpBoardToCanvas } from "@/lib/pdp-board-import";
import { pdpBoardLabFixture } from "./pdp-board-lab-fixture";

// Stable identity: a fresh object on every render remounts the tldraw editor and drops shapes.
const labComponents = { LoadingScreen };

/**
 * Dev lab for the PDP pack board import.
 *
 * Inserts the real pilot board (12 images + editable text layers) into a live tldraw canvas so
 * the mapping from board document to canvas shapes can be exercised and reviewed by hand.
 */
export function PdpBoardLabPage() {
  // Image shapes render the media surface, which reads the canvas namespace. Loading it here
  // keeps that first render from suspending and remounting the editor with an empty store.
  useTranslation("canvas");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [status, setStatus] = useState<string>("Not inserted");
  const insertedRef = useRef<TLShapeId[]>([]);
  const handleMount = useCallback((mounted: Editor) => {
    // Handy for poking the canvas from devtools while reviewing the mapping.
    (globalThis as { __pdpLabEditor?: Editor }).__pdpLabEditor = mounted;
    setEditor(mounted);
  }, []);

  const insert = useCallback(() => {
    if (!editor) return;
    try {
      const result = applyPdpBoardToCanvas(editor, pdpBoardLabFixture, {
        resolveImageSrc: (src) => src,
      });
      insertedRef.current = [...result.shapeIds];
      editor.zoomToFit({ animation: { duration: 280 } });
      setStatus(`${result.shapeIds.length} shapes · ${result.assetCount} images`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Insert failed");
    }
  }, [editor]);

  const clear = useCallback(() => {
    if (!editor) return;
    if (insertedRef.current.length > 0) {
      editor.deleteShapes(insertedRef.current);
      insertedRef.current = [];
    }
    setStatus("Cleared");
  }, [editor]);

  const reinsert = useCallback(() => {
    if (!editor) return;
    if (insertedRef.current.length > 0) editor.deleteShapes(insertedRef.current);
    insertedRef.current = [];
    insert();
  }, [editor, insert]);

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <Tldraw
        assetUrls={canvasAssetUrls}
        shapeUtils={canvasShapeUtils}
        components={labComponents}
        onMount={handleMount}
      />
      <div className="absolute top-4 left-4 z-10 w-[min(420px,calc(100vw-2rem))] rounded-lg border border-border bg-background/95 p-4 shadow-lg backdrop-blur">
        <div className="flex items-center gap-2">
          <Layout className="size-4 text-primary" />
          <h1 className="font-medium text-sm">PDP board lab</h1>
        </div>
        <p className="mt-2 text-muted-foreground text-xs">
          Inserts the ceramic dripper pilot board: 12 images plus one editable text shape per copy
          field. Double-click any text to edit it.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={insert} disabled={!editor}>
            Insert board
          </Button>
          <Button size="sm" variant="outline" onClick={reinsert} disabled={!editor}>
            <ArrowCounterClockwise className="size-3.5" />
            Re-insert
          </Button>
          <Button size="sm" variant="outline" onClick={clear} disabled={!editor}>
            <Trash className="size-3.5" />
            Clear
          </Button>
        </div>
        <p className="mt-3 font-mono text-[11px] text-muted-foreground">{status}</p>
      </div>
    </div>
  );
}
