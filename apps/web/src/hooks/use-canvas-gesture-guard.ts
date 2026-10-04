import { useEffect } from "react";
import { useLocation } from "react-router";

const CANVAS_ROUTE_PREFIX = "/canvas/";

function shouldSkipGuard(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("[data-allow-browser-gesture]"));
}

/**
 * Global guard for browser-native navigation/zoom gestures on canvas routes.
 * Keep this at app level so history navigation / bfcache restores do not bypass it.
 */
export function useCanvasGestureGuard() {
  const { pathname } = useLocation();
  const isCanvasRoute =
    pathname.startsWith(CANVAS_ROUTE_PREFIX) || pathname.startsWith("/review/project/");

  useEffect(() => {
    if (!isCanvasRoute) return;

    const applyOverscrollGuard = () => {
      document.documentElement.style.overscrollBehaviorX = "none";
      document.body.style.overscrollBehaviorX = "none";
    };

    const clearOverscrollGuard = () => {
      document.documentElement.style.overscrollBehaviorX = "";
      document.body.style.overscrollBehaviorX = "";
    };

    const handleWheel = (e: WheelEvent) => {
      if (shouldSkipGuard(e.target)) return;
      if (Math.abs(e.deltaX) > 0 || e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };

    const reinforceGuard = () => {
      if (document.visibilityState === "hidden") return;
      applyOverscrollGuard();
    };

    applyOverscrollGuard();
    document.addEventListener("wheel", handleWheel, { capture: true, passive: false });
    window.addEventListener("pageshow", reinforceGuard);
    window.addEventListener("focus", reinforceGuard);
    window.addEventListener("popstate", reinforceGuard);
    document.addEventListener("visibilitychange", reinforceGuard);

    return () => {
      document.removeEventListener("wheel", handleWheel, { capture: true });
      window.removeEventListener("pageshow", reinforceGuard);
      window.removeEventListener("focus", reinforceGuard);
      window.removeEventListener("popstate", reinforceGuard);
      document.removeEventListener("visibilitychange", reinforceGuard);
      clearOverscrollGuard();
    };
  }, [isCanvasRoute]);
}
