import { expect, it, vi } from "vitest";
import { createCloseGuard, createLeaveGuard, createQuitController, settledWithin } from "./quit";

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

it("repeats a reload until the page has saved, then lets it through", async () => {
  vi.useFakeTimers();
  try {
    let saved = false;
    const events: string[] = [];
    const close = vi.fn();
    const guard = createLeaveGuard(close, () => {
      throw Error("unexpected dialog");
    });
    const reload = () => {
      if (!saved) {
        events.push("blocked");
        expect(guard.blocked()).toBe(false);
        return;
      }
      events.push("reloaded");
      guard.reset();
    };
    guard.leave(reload);
    await vi.advanceTimersByTimeAsync(1000);
    saved = true;
    await vi.advanceTimersByTimeAsync(2000);
    expect(events.at(-1)).toBe("reloaded");
    expect(events.filter((event) => event === "reloaded")).toHaveLength(1);
    expect(close).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

it("asks before leaving unsaved work behind, and a window close takes over", () => {
  vi.useFakeTimers();
  try {
    const action = vi.fn();
    const close = vi.fn();
    const discard = vi.fn(() => false);
    const guard = createLeaveGuard(close, discard);
    guard.leave(action);
    guard.blocked();
    vi.advanceTimersByTime(4000);
    expect(guard.blocked()).toBe(false);
    expect(discard).toHaveBeenLastCalledWith(true);

    guard.leave(action);
    action.mockClear();
    expect(guard.closing()).toBe(true);
    guard.blocked();
    vi.advanceTimersByTime(500);
    expect(close).toHaveBeenCalledOnce();
    expect(action).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

it("does not prevent an unload nobody asked for", () => {
  const guard = createLeaveGuard(vi.fn(), () => true);
  expect(guard.blocked()).toBe(false);
});

it("waits for a start in progress, but not for a failed or endless one", async () => {
  vi.useFakeTimers();
  try {
    let finish: (value: string) => void = () => {};
    const starting = settledWithin(new Promise<string>((resolve) => (finish = resolve)), 1000);
    await vi.advanceTimersByTimeAsync(900);
    finish("backend");
    expect(await starting).toBe("backend");
    expect(await settledWithin(Promise.reject(Error("failed")), 1000)).toBeUndefined();
    expect(await settledWithin(undefined, 1000)).toBeUndefined();
    const endless = settledWithin(new Promise(() => {}), 1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await endless).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
