import { handleEmbeddedCanvasWheel } from "@/lib/canvas-embedded-wheel";

export function nodeFlowWheelGuard(element: HTMLElement | null) {
  if (!element) return;
  const handleWheel = (event: WheelEvent) => {
    // The guard sits outside the scroller. Route both axes to the list even
    // when the pointer is over a clipped cell, and keep zoom gestures guarded.
    if (event.deltaX && !event.ctrlKey && !event.metaKey && event.target instanceof Element) {
      const list = event.target.closest(".nf-timeline-list, .nf-storyboard-scroll");
      if (list && list.scrollWidth > list.clientWidth) {
        event.stopPropagation();
        if (event.defaultPrevented) return;
        const unit = event.deltaMode === 1 ? 16 : 1;
        const dx = event.deltaX * (event.deltaMode === 2 ? list.clientWidth : unit);
        if (event.cancelable) {
          event.preventDefault();
          list.scrollLeft += dx;
          list.scrollTop += event.deltaY * (event.deltaMode === 2 ? list.clientHeight : unit);
        } else {
          // Chromium can send non-cancelable wheel events over table cells
          // without moving the containing scroller. Allow native scrolling first.
          const left = list.scrollLeft;
          requestAnimationFrame(() => {
            if (list.isConnected && list.scrollLeft === left) list.scrollLeft += dx;
          });
        }
        return;
      }
    }
    handleEmbeddedCanvasWheel(element, event, { interactive: true });
  };
  element.addEventListener("wheel", handleWheel, { passive: false });
  return () => element.removeEventListener("wheel", handleWheel);
}
