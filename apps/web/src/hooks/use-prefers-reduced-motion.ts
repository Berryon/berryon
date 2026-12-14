import { useCallback, useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Live `prefers-reduced-motion` preference. Unlike framer-motion's `useReducedMotion`, which reads
 * the setting once per mounted component, this re-renders when the user flips the OS setting, so
 * autoplaying media can stop while the page stays open.
 */
export function usePrefersReducedMotion(): boolean {
  const subscribe = useCallback((notify: () => void) => {
    const media = window.matchMedia(QUERY);
    media.addEventListener("change", notify);
    return () => media.removeEventListener("change", notify);
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
