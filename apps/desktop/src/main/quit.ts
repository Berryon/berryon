export type QuitAction = "quit" | "relaunch" | "install";

export function createQuitController(host: {
  closeWindows: () => boolean;
  stopBackend: () => Promise<void>;
  finish: (action: QuitAction) => void;
}) {
  let pending: QuitAction | undefined;
  let stopping = false;
  let stopped = false;
  function windowsClosed() {
    if (!pending || stopping) return;
    stopping = true;
    const action = pending;
    void host.stopBackend().finally(() => {
      stopped = true;
      host.finish(action);
    });
  }
  return {
    get pending() {
      return Boolean(pending);
    },
    get stopped() {
      return stopped;
    },
    request(action: QuitAction) {
      if (pending) return;
      pending = action;
      if (!host.closeWindows()) windowsClosed();
    },
    cancel() {
      if (!stopping) pending = undefined;
    },
    windowsClosed,
  };
}

export function createCloseGuard(retry: () => void, discard: () => boolean) {
  let started: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function reset() {
    clearTimeout(timer);
    timer = undefined;
    started = undefined;
  }
  return {
    closing() {
      if (started !== undefined) return false;
      started = Date.now();
      return true;
    },
    blocked() {
      if (started === undefined) return false;
      if (Date.now() - started >= 3500) {
        reset();
        return discard();
      }
      timer ??= setTimeout(() => {
        timer = undefined;
        retry();
      }, 500);
      return false;
    },
    reset,
  };
}

export function createLeaveGuard(close: () => void, discard: (leaving: boolean) => boolean) {
  let leaving: (() => void) | undefined;
  const guard = createCloseGuard(
    () => (leaving ? leaving() : close()),
    () => {
      const wasLeaving = Boolean(leaving);
      leaving = undefined;
      return discard(wasLeaving);
    },
  );
  function reset() {
    leaving = undefined;
    guard.reset();
  }
  return {
    leave(action: () => void) {
      reset();
      leaving = action;
      guard.closing();
      action();
    },
    closing() {
      if (leaving) reset();
      return guard.closing();
    },
    blocked: guard.blocked,
    reset,
  };
}

export async function settledWithin<T>(work: Promise<T> | undefined, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(resolve, ms, undefined);
  });
  try {
    return await Promise.race([work?.catch(() => undefined), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
