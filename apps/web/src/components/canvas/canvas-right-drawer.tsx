import { useEditor } from "tldraw";
import { ReviewCommentsDrawerPanel } from "@/components/review/review-comments";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import { isComposingKey } from "@/lib/ime-keyboard";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { GenerationTaskPanel } from "./generation-task-panel";
import { useCanvasHistoryRecorder } from "./layers-panel/canvas-history-section";
import { LayersPanel } from "./layers-panel/layers-panel";

/**
 * Full-height drawer docked on the right of the canvas (left of a right-docked Agent). Layers,
 * Generated files and Comments share it, one at a time. Mount it inside tldraw so the
 * History recorder runs even while the drawer is closed.
 */
export function CanvasRightDrawer({ projectId }: { projectId: string }) {
  const editor = useEditor();
  const rightDrawer = useCanvasRailStore((state) => state.rightDrawer);
  const setRightDrawer = useCanvasRailStore((state) => state.setRightDrawer);
  useCanvasHistoryRecorder(editor);

  if (rightDrawer === null) return null;
  const close = () => setRightDrawer(null);

  return (
    <OverlayLayer.Provider value={250}>
      <aside
        data-canvas-right-drawer={rightDrawer}
        className="pointer-events-auto fixed top-0 bottom-0 z-250 flex w-[280px] flex-col border-l border-border bg-popover/95 shadow-[-12px_0_32px_rgba(0,0,0,0.18)] backdrop-blur-xl max-sm:w-full"
        style={{ right: "var(--agent-right-dock-inset, 0px)" }}
        onWheel={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (
            event.key === "Escape" &&
            !event.defaultPrevented &&
            !isComposingKey(event.nativeEvent)
          ) {
            close();
          }
        }}
      >
        {rightDrawer === "layers" ? <LayersPanel onClose={close} /> : null}
        {rightDrawer === "files" ? (
          <GenerationTaskPanel projectId={projectId} onClose={close} />
        ) : null}
        {rightDrawer === "comments" ? (
          <ReviewCommentsDrawerPanel projectId={projectId} onClose={close} />
        ) : null}
      </aside>
    </OverlayLayer.Provider>
  );
}
