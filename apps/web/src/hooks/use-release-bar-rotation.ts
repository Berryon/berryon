import { useCallback, useEffect, useState } from "react";
import {
  advanceRotation,
  RELEASE_BAR_ROTATION_MS,
  type ReleaseBarRotation,
  shouldAutoRotate,
} from "@/components/layout/release-bar-rotation";

/**
 * Owns only the announcement bar's index. Auto-advance stops after one full cycle, while the
 * pointer or keyboard focus is inside the bar, and for reduced-motion visitors.
 */
export function useReleaseBarRotation({ count, paused }: { count: number; paused: boolean }) {
  const [rotation, setRotation] = useState<ReleaseBarRotation>({ index: 0, stopped: false });
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setReducedMotion(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false);
  }, []);

  useEffect(() => {
    // Campaigns arrive in an effect, so count starts at 0 and grows. Never latch `stopped`
    // here: that would keep the timer from ever starting once the real count lands.
    if (count <= 1) return;
    setRotation((prev) => (prev.index >= count ? { index: 0, stopped: false } : prev));
  }, [count]);

  useEffect(() => {
    if (!shouldAutoRotate(count, reducedMotion) || paused || rotation.stopped) return;
    const timer = setInterval(() => {
      setRotation((prev) => advanceRotation(prev.index, count));
    }, RELEASE_BAR_ROTATION_MS);
    return () => clearInterval(timer);
  }, [count, paused, reducedMotion, rotation.stopped]);

  const select = useCallback((index: number) => {
    setRotation({ index, stopped: true });
  }, []);

  return { index: rotation.index, select };
}
