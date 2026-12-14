import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { usePrefersReducedMotion } from "./use-prefers-reduced-motion";

const dom = installDomTestGlobals();
const { act } = await import("react");
const { renderHook, cleanup } = await import("@testing-library/react");
const originalMatchMedia = window.matchMedia;
afterEach(() => {
  cleanup();
  window.matchMedia = originalMatchMedia;
});
after(() => dom.restore());

function stubMedia(initial: boolean) {
  const state = { matches: initial, listeners: new Set<() => void>(), queries: [] as string[] };
  window.matchMedia = ((query: string) => {
    state.queries.push(query);
    return {
      get matches() {
        return state.matches;
      },
      addEventListener: (_type: string, listener: () => void) => state.listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) =>
        state.listeners.delete(listener),
    };
  }) as unknown as typeof window.matchMedia;
  return state;
}

test("reports the current reduced-motion preference", () => {
  const media = stubMedia(true);
  const { result } = renderHook(() => usePrefersReducedMotion());
  assert.equal(result.current, true);
  assert.ok(media.queries.every((query) => query === "(prefers-reduced-motion: reduce)"));
});

test("re-renders when the OS setting changes while mounted", () => {
  const media = stubMedia(false);
  const { result } = renderHook(() => usePrefersReducedMotion());
  assert.equal(result.current, false);
  act(() => {
    media.matches = true;
    for (const listener of media.listeners) listener();
  });
  assert.equal(result.current, true);
  act(() => {
    media.matches = false;
    for (const listener of media.listeners) listener();
  });
  assert.equal(result.current, false);
});

test("unsubscribes from the media query on unmount", () => {
  const media = stubMedia(false);
  const { unmount } = renderHook(() => usePrefersReducedMotion());
  assert.equal(media.listeners.size, 1);
  unmount();
  assert.equal(media.listeners.size, 0);
});
