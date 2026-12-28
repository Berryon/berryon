import { type ReactFlowState, useStoreApi } from "@xyflow/react";
import { useLayoutEffect } from "react";

type Store = Pick<ReturnType<typeof useStoreApi>, "getState" | "subscribe">;
type Canvas = Pick<ReactFlowState, "domNode" | "transform">;

const MAX_SCALE = 4;
const canvases = new WeakMap<Store, { users: number; stop: () => void }>();

export function shareNodeFlowZoom(store: Store): () => void {
  const shared = canvases.get(store);
  if (shared) shared.users += 1;
  else {
    let applied = 0;
    let element: Canvas["domNode"] = null;
    const apply = ({ domNode, transform: [, , zoom] }: Canvas) => {
      if (!domNode || !(zoom > 0) || (zoom === applied && domNode === element)) return;
      applied = zoom;
      element = domNode;
      const scale = Math.min(MAX_SCALE, 1 / zoom);
      domNode.style.setProperty("--canvas-zoom", String(1 / scale));
      domNode.style.setProperty("--canvas-inv-zoom", String(scale));
    };
    apply(store.getState());
    canvases.set(store, { users: 1, stop: store.subscribe(apply) });
  }
  return () => {
    const entry = canvases.get(store);
    if (!entry) return;
    entry.users -= 1;
    if (entry.users > 0) return;
    entry.stop();
    canvases.delete(store);
  };
}

export function useNodeFlowZoomVariables() {
  const store = useStoreApi();
  useLayoutEffect(() => shareNodeFlowZoom(store), [store]);
}
