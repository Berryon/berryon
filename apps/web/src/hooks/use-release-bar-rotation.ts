import { useCallback, useEffect, useState } from "react";
import {
  advanceRotation,
  RELEASE_BAR_ROTATION_MS,
  shouldAutoRotate,
} from "@/components/layout/release-bar-rotation";

/**
 * Owns only the announcement bar's index. The queue cycles continuously, pausing while the
 * pointer or keyboard focus is inside the bar, and never auto-advances for reduced-motion visitors.
 */
export function useReleaseBarRotation({ count, paused }: { count: number; paused: boolean }) {
  const [index, setIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setReducedMotion(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false);
  }, []);

  useEffect(() => {
    // Campaigns arrive in an effect, so the count can shrink or grow after mount.
    setIndex((prev) => (prev >= count ? 0 : prev));
  }, [count]);

  useEffect(() => {
    if (!shouldAutoRotate(count, reducedMotion) || paused) return;
    const timer = setInterval(() => {
      setIndex((prev) => advanceRotation(prev, count).index);
    }, RELEASE_BAR_ROTATION_MS);
    return () => clearInterval(timer);
  }, [count, paused, reducedMotion]);

  const select = useCallback((next: number) => {
    setIndex(next);
  }, []);

  return { index, select };
}
