import { type RefObject, useEffect } from "react";

/**
 * Prevent browser native pinch-to-zoom on an element.
 * Handles Ctrl/Meta+wheel (Chrome/Firefox) and gesture events (Safari trackpad).
 */
export function usePreventBrowserZoom(ref: RefObject<HTMLElement | null>) {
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
