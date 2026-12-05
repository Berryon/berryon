export const MATERIALIZATION_TIMEOUT_MS = 240_000;

export class MediaProcessorTimeoutError extends Error {
  readonly status = 504;

  constructor(message = "media materialization timed out") {
    super(message);
    this.name = "MediaProcessorTimeoutError";
  }
}

export function materializationDeadline(requested?: number): number {
  return Math.min(requested ?? Infinity, Date.now() + MATERIALIZATION_TIMEOUT_MS);
}

export function remainingTime(deadlineAt: number): number {
  const remaining = deadlineAt - Date.now();
  if (remaining <= 0) throw new MediaProcessorTimeoutError();
  return remaining;
}

export async function withDeadline<T>(
  deadlineAt: number,
  operation: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const remaining = remainingTime(deadlineAt);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new MediaProcessorTimeoutError();
      controller.abort(error);
      reject(error);
    }, remaining);
  });
  try {
    const result = await Promise.race([operation(controller.signal), timeout]);
    remainingTime(deadlineAt);
    return result;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    controller.abort();
  }
}
