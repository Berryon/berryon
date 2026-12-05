const CANVAS_SAVE_TIMEOUT_ERROR_NAME = "CanvasSaveTimeoutError";

/**
 * Raised when a canvas save request has not settled within its allotted timeout.
 * The underlying request is deliberately not cancelled; callers treat this as an
 * unconfirmed save failure and keep the canvas dirty for retry.
 */
export class CanvasSaveTimeoutError extends Error {
  readonly timeoutMs: number;

  constructor(timeoutMs: number) {
    super(`Canvas save did not settle within ${timeoutMs}ms`);
    this.name = CANVAS_SAVE_TIMEOUT_ERROR_NAME;
    this.timeoutMs = timeoutMs;
  }
}

function assertValidTimeoutMs(timeoutMs: number): void {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError(
      `runWithSaveTimeout requires a positive finite timeoutMs, received ${String(timeoutMs)}`,
    );
  }
}

/**
 * Settles with `operation` when it resolves or rejects before `timeoutMs`, otherwise
 * rejects with a {@link CanvasSaveTimeoutError}. The timeout timer is always cleared,
 * and a rejection arriving after the timeout is consumed internally so it can never
 * surface as an unhandled rejection.
 */
export function runWithSaveTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
  assertValidTimeoutMs(timeoutMs);

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      reject(new CanvasSaveTimeoutError(timeoutMs));
    }, timeoutMs);

    const settle = (action: () => void) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      action();
    };

    // Attach handlers synchronously so a late rejection from `operation` is always consumed.
    operation.then(
      (value) => settle(() => resolve(value)),
      (error: unknown) => settle(() => reject(error)),
    );
  });
}
