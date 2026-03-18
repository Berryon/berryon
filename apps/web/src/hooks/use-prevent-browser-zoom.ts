import { useEffect } from "react";

/**
 * Prevent browser native gestures while the canvas page is mounted:
 * - Pinch-to-zoom: Ctrl/Meta+wheel (Chrome/Firefox) and gesture events (Safari) on the element
 * Global swipe-back interception is handled by useCanvasGestureGuard.
 * This hook only handles element-level pinch/gesture behavior.
 */
export function usePreventBrowserZoom(element: HTMLElement | null) {
  useEffect(() => {
    if (!element) return;

    const preventZoom = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    };
    const preventGesture = (e: Event) => e.preventDefault();

    element.addEventListener("wheel", preventZoom, { passive: false });
    element.addEventListener("gesturestart", preventGesture);
    element.addEventListener("gesturechange", preventGesture);
    element.addEventListener("gestureend", preventGesture);
    return () => {
      element.removeEventListener("wheel", preventZoom);
      element.removeEventListener("gesturestart", preventGesture);
      element.removeEventListener("gesturechange", preventGesture);
      element.removeEventListener("gestureend", preventGesture);
    };
  }, [element]);
}
