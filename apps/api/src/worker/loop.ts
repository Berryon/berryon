import type { ClaimedTaskExecutionPayload } from "../lib/generation-task-repository";

type ClaimableTask = ClaimedTaskExecutionPayload;

interface WorkerLoopOptions<TTask extends ClaimableTask = ClaimableTask> {
  repository: {
    claimNextQueuedTask: (options: {
      staleAfterMs: number;
      now?: Date;
    }) => Promise<TTask | null>;
  };
  executeTask: (task: TTask, options: { signal?: AbortSignal }) => Promise<void>;
  concurrency: number;
  pollIntervalMs: number;
  staleAfterMs: number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  signal?: AbortSignal;
  logger?: Pick<Console, "error">;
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

export async function runWorkerLoop<TTask extends ClaimableTask = ClaimableTask>(
  options: WorkerLoopOptions<TTask>,
) {
  const logger = options.logger ?? console;
  const sleep = options.sleep ?? defaultSleep;
  const activeTasks = new Set<Promise<void>>();

  const startTask = (task: TTask) => {
    const execution = options
      .executeTask(task, { signal: options.signal })
      .catch((error) => {
        logger.error(`[Worker] Task ${task.id} execution failed`, error);
      })
      .finally(() => {
        activeTasks.delete(execution);
      });

    activeTasks.add(execution);
  };

  while (!options.signal?.aborted) {
    let claimedAny = false;

    while (activeTasks.size < options.concurrency && !options.signal?.aborted) {
      const task = await options.repository.claimNextQueuedTask({
        staleAfterMs: options.staleAfterMs,
        now: new Date(),
      });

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
      await sleep(options.pollIntervalMs, options.signal);
      continue;
    }

    if (!claimedAny && activeTasks.size > 0) {
      const waits: Promise<void>[] = [...activeTasks, waitForAbort(options.signal)];
      if (activeTasks.size < options.concurrency) {
        waits.push(sleep(options.pollIntervalMs, options.signal));
      }
      await Promise.race(waits);
    }
  }

  await Promise.allSettled(activeTasks);
}
