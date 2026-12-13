import { type PointerEvent as ReactPointerEvent, useLayoutEffect, useRef } from "react";

interface DragHandlers {
  move: (event: PointerEvent) => void;
  finish?: () => void;
  cancel?: () => void;
}

/** One gesture per owner. Only a matching pointerup can commit it. */
export function usePointerDrag(scope: string) {
  const active = useRef<(() => void) | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a tool or target change cancels the old gesture
  useLayoutEffect(() => () => active.current?.(), [scope]);
  return ({ currentTarget, pointerId }: ReactPointerEvent<HTMLElement>, handlers: DragHandlers) => {
    if (active.current) return;
    const view = currentTarget.ownerDocument.defaultView;
    if (!view) return;
    function move(event: PointerEvent) {
      if (event.pointerId === pointerId) handlers.move(event);
    }
    function end(event: PointerEvent) {
      if (event.pointerId === pointerId) stop(event.type === "pointerup");
    }
    function cancel() {
      stop(false);
    }
    function stop(commit: boolean) {
      if (active.current !== cancel) return;
      active.current = null;
      view?.removeEventListener("pointermove", move, true);
      view?.removeEventListener("pointerup", end, true);
      view?.removeEventListener("pointercancel", end, true);
      view?.removeEventListener("blur", cancel);
      currentTarget.removeEventListener("lostpointercapture", end);
      try {
        if (currentTarget.hasPointerCapture?.(pointerId))
          currentTarget.releasePointerCapture(pointerId);
      } catch {
        // Ignore release errors when the pointer or target is no longer active.
      }
      if (commit) handlers.finish?.();
      else handlers.cancel?.();
    }
    active.current = cancel;
    view.addEventListener("pointermove", move, true);
    view.addEventListener("pointerup", end, true);
    view.addEventListener("pointercancel", end, true);
    view.addEventListener("blur", cancel);
    currentTarget.addEventListener("lostpointercapture", end);
    if (currentTarget.isConnected) {
      try {
        currentTarget.setPointerCapture?.(pointerId);
      } catch {
        // Keep window-level tracking active when pointer capture throws for inactive pointers.
      }
    }
  };
}
