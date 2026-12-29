import type { ClaimedTaskExecutionPayload } from "../lib/generation-task-repository";

type ClaimableTask = ClaimedTaskExecutionPayload;

interface WorkerLoopOptions<TTask extends ClaimableTask = ClaimableTask> {
  repository: {
    claimNextQueuedTask: (options: { staleAfterMs: number; now?: Date }) => Promise<TTask | null>;
  };
  executeTask: (task: TTask, options: { signal?: AbortSignal }) => Promise<void>;
  desktop?: DesktopWorkerControl;
  concurrency: number;
  pollIntervalMs: number;
  staleAfterMs: number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  signal?: AbortSignal;
  logger?: Pick<Console, "error">;
}

export class DesktopWorkerControl {
  readonly active = new Map<string, Promise<void>>();
  claiming?: Promise<unknown>;
  paused?: Promise<void>;
  private resolvePause?: () => void;
  wake = new AbortController();

  async pause() {
    this.paused ??= new Promise<void>((resolve) => {
      this.resolvePause = resolve;
    });
    this.wake.abort();
    await this.claiming?.catch(() => {});
    await Promise.allSettled(this.active.values());
  }

  resume() {
    if (!this.paused) return;
    this.wake = new AbortController();
    this.resolvePause?.();
    this.paused = undefined;
  }
}

function defaultSleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function waitForAbort(signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (!signal) {
      return;
    }

    if (signal.aborted) {
      resolve();
      return;
    }

    signal.addEventListener("abort", () => resolve(), { once: true });
  });
}

// Drizzle wraps the PostgreSQL error. A lock timeout, deadlock or serialization
// conflict rolls the claim back, leaving the task available for the next poll.
function isTransientClaimConflict(error: unknown) {
  for (let depth = 0; depth < 4 && error instanceof Error; depth++) {
    if ("code" in error && ["55P03", "40P01", "40001"].includes(String(error.code))) return true;
    error = error.cause;
  }
  return false;
}

export async function runWorkerLoop<TTask extends ClaimableTask = ClaimableTask>(
  options: WorkerLoopOptions<TTask>,
) {
  const logger = options.logger ?? console;
  const sleep = options.sleep ?? defaultSleep;
  const { desktop } = options;
  const activeTasks = new Set<Promise<void>>();
  const pollSignal = () =>
    desktop && options.signal
      ? AbortSignal.any([options.signal, desktop.wake.signal])
      : (desktop?.wake.signal ?? options.signal);

  const startTask = (task: TTask) => {
    const execution = options
      .executeTask(task, { signal: options.signal })
      .catch((error) => {
        logger.error(`[Worker] Task ${task.id} execution failed`, error);
      })
      .finally(() => {
        activeTasks.delete(execution);
        desktop?.active.delete(task.id);
      });

    activeTasks.add(execution);
    desktop?.active.set(task.id, execution);
  };

  poll: while (!options.signal?.aborted) {
    if (desktop?.paused) {
      await desktop.paused;
      continue;
    }
    let claimedAny = false;

    while (activeTasks.size < options.concurrency && !options.signal?.aborted && !desktop?.paused) {
      let task: TTask | null;
      try {
        const claim = options.repository.claimNextQueuedTask({
          staleAfterMs: options.staleAfterMs,
          now: new Date(),
        });
        if (desktop) desktop.claiming = claim;
        task = await claim;
      } catch (error) {
        const conflict = isTransientClaimConflict(error);
        if (!desktop && !conflict) throw error;
        logger.error(
          conflict
            ? "[Worker] Claim transaction conflicted, retrying after poll interval"
            : "[Worker] Claim failed, retrying",
        );
        await sleep(
          conflict ? options.pollIntervalMs : Math.max(1000, options.pollIntervalMs),
          pollSignal(),
        );
        continue poll;
      } finally {
        if (desktop) desktop.claiming = undefined;
      }

      if (!task) {
        break;
      }

      claimedAny = true;
      startTask(task);
    }

    if (options.signal?.aborted) {
      break;
    }

    if (activeTasks.size === 0 && !claimedAny) {
      await sleep(options.pollIntervalMs, pollSignal());
      continue;
    }

    if (!claimedAny && activeTasks.size > 0) {
      const waits: Promise<void>[] = [...activeTasks];
      if (!desktop || activeTasks.size >= options.concurrency)
        waits.push(waitForAbort(pollSignal()));
      if (activeTasks.size < options.concurrency) {
        waits.push(sleep(options.pollIntervalMs, pollSignal()));
      }
      await Promise.race(waits);
    }
  }

  await Promise.allSettled(activeTasks);
}
