import { expect, it, vi } from "vitest";
import { createShutdownHandler } from "./shutdown";

it("forces a stuck shutdown on SIGTERM or deadline", async () => {
  vi.useFakeTimers();
  try {
    for (const signal of [true, false]) {
      const exit = vi.fn();
      const stop = createShutdownHandler(() => new Promise(() => {}), exit);
      void stop();
      await stop();
      expect(exit).not.toHaveBeenCalled();
      if (signal) await stop(true);
      else vi.advanceTimersByTime(4000);
      expect(exit).toHaveBeenCalledWith(1);
    }
  } finally {
    vi.useRealTimers();
  }
});
