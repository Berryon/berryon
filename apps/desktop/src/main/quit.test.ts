import { expect, it, vi } from "vitest";
import { createCloseGuard, createQuitController } from "./quit";

it.each(["quit", "install", "relaunch"] as const)(
  "keeps the backend alive until autosave and all windows close for %s",
  async (action) => {
    vi.useFakeTimers();
    try {
      const events: string[] = [];
      const host = {
        closeWindows: () => true,
        stopBackend: async () => {
          events.push("shutdown");
        },
        finish: () => events.push(action),
      };
      const quit = createQuitController(host);
      const guard = createCloseGuard(
        () => {
          guard.closing();
          if (!events.length) guard.blocked();
          else quit.windowsClosed();
        },
        () => {
          throw Error("unexpected dialog");
        },
      );
      quit.request(action);
      guard.closing();
      expect(guard.blocked()).toBe(false);
      await vi.advanceTimersByTimeAsync(2000);
      expect(events).toEqual([]);
      events.push("saved");
      await vi.advanceTimersByTimeAsync(500);
      expect(events).toEqual(["saved", "shutdown", action]);
      expect(quit.stopped).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  },
);
it("offers keep open or discard for a persistent veto, including a plain window close", () => {
  vi.useFakeTimers();
  try {
    const stopBackend = vi.fn(async () => {});
    const quit = createQuitController({ closeWindows: () => true, stopBackend, finish: vi.fn() });
    const discard = vi.fn(() => {
      quit.cancel();
      return false;
    });
    const retry = vi.fn();
    const guard = createCloseGuard(retry, discard);
    quit.request("relaunch");
    guard.closing();
    expect(guard.blocked()).toBe(false);
    vi.advanceTimersByTime(4000);
    expect(guard.blocked()).toBe(false);
    expect(quit.pending).toBe(false);
    expect(stopBackend).not.toHaveBeenCalled();
    discard.mockReturnValue(true);
    guard.closing();
    vi.advanceTimersByTime(4000);
    expect(guard.blocked()).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});
