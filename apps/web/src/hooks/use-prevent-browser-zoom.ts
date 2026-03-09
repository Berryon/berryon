import { type RefObject, useEffect } from "react";

/**
 * Prevent browser native gestures while the canvas page is mounted:
 * - Pinch-to-zoom: Ctrl/Meta+wheel (Chrome/Firefox) and gesture events (Safari) on the element
 * - Swipe-back/forward navigation: horizontal trackpad scroll (macOS) on the DOCUMENT level
 *
 * Swipe-back is intercepted at the document level because some UI (dropdowns,
 * dialogs) renders via React portals to document.body, outside the canvas
 * container. A container-level handler would miss those elements.
 */
export function usePreventBrowserZoom(ref: RefObject<HTMLElement | null>) {
  // Document-level: prevent horizontal swipe-back/forward navigation (macOS trackpad)
  useEffect(() => {
    const preventSwipeBack = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > 0) e.preventDefault();
    };
    document.addEventListener("wheel", preventSwipeBack, { passive: false });
    return () => document.removeEventListener("wheel", preventSwipeBack);
  }, []);

  // Element-level: prevent pinch-to-zoom and Safari gesture events
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const preventZoom = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    };
    const preventGesture = (e: Event) => e.preventDefault();

    el.addEventListener("wheel", preventZoom, { passive: false });
    el.addEventListener("gesturestart", preventGesture);
    el.addEventListener("gesturechange", preventGesture);
    el.addEventListener("gestureend", preventGesture);
    return () => {
      el.removeEventListener("wheel", preventZoom);
      el.removeEventListener("gesturestart", preventGesture);
      el.removeEventListener("gesturechange", preventGesture);
      el.removeEventListener("gestureend", preventGesture);
    };
  }, [ref]);
}
