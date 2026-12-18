import {
  isMuseVideo2PromoActive,
  MUSE_VIDEO_2_PROMO_END_MS,
  MUSE_VIDEO_2_PROMO_START_MS,
} from "@repo/shared";
import { useSyncExternalStore } from "react";

const subscribers = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

function schedule() {
  clearTimeout(timer);
  const now = Date.now();
  const next =
    now < MUSE_VIDEO_2_PROMO_START_MS ? MUSE_VIDEO_2_PROMO_START_MS : MUSE_VIDEO_2_PROMO_END_MS;
  if (next > now) timer = setTimeout(refresh, Math.min(next - now, 2_147_483_647));
}

function refresh() {
  schedule();
  for (const notify of subscribers) notify();
}

function subscribe(notify: () => void) {
  if (typeof window === "undefined") return () => {};
  subscribers.add(notify);
  if (subscribers.size === 1) {
    schedule();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
  }
  return () => {
    subscribers.delete(notify);
    if (subscribers.size) return;
    clearTimeout(timer);
    window.removeEventListener("focus", refresh);
    window.removeEventListener("pageshow", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}

export function useMuseVideo2Promo(): boolean {
  return useSyncExternalStore(subscribe, isMuseVideo2PromoActive, () => false);
}

export function useMuseVideo2QuoteTime() {
  return useMuseVideo2Promo() ? MUSE_VIDEO_2_PROMO_START_MS : MUSE_VIDEO_2_PROMO_END_MS;
}
