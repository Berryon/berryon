/**
 * Canvas event system for cross-component communication
 * Uses native CustomEvent for zero-dependency, decoupled event handling
 */

// Canvas event types
export const CANVAS_EVENTS = {
  REQUEST_SAVE: "canvas:requestSave",
  REQUEST_COMPOSER_REFERENCE: "canvas:requestComposerReference",
  SAVED: "canvas:saved",
  SAVE_ERROR: "canvas:saveError",
} as const;

/**
 * Request canvas to save immediately (silent save)
 * Call this after operations like upload complete, AI generation complete, etc.
 */
export function requestCanvasSave(requestId?: string, dirtyOnly = false) {
  window.dispatchEvent(
    new CustomEvent(CANVAS_EVENTS.REQUEST_SAVE, { detail: { requestId, dirtyOnly } }),
  );
}

export function requestCanvasSaveAndWait(timeoutMs = 30_000, dirtyOnly = false): Promise<void> {
  const requestId = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const cleanupSaved = onCanvasSaved((savedRequestId) => {
      if (savedRequestId !== requestId) return;
      cleanup();
      resolve();
    });
    const cleanupError = onCanvasSaveError((error, failedRequestId) => {
      if (failedRequestId !== requestId) return;
      cleanup();
      reject(error ?? new Error("Canvas save failed"));
    });
    const timeout = globalThis.setTimeout(() => {
      cleanup();
      reject(new Error("Canvas save confirmation timed out"));
    }, timeoutMs);
    const cleanup = () => {
      globalThis.clearTimeout(timeout);
      cleanupSaved();
      cleanupError();
    };
    requestCanvasSave(requestId, dirtyOnly);
  });
}

/**
 * Subscribe to canvas save request events
 * @returns Unsubscribe function
 */
export function onCanvasSaveRequest(callback: (requestId?: string, dirtyOnly?: boolean) => void) {
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<{ requestId?: string; dirtyOnly?: boolean }>).detail;
    callback(detail?.requestId, detail?.dirtyOnly);
  };
  window.addEventListener(CANVAS_EVENTS.REQUEST_SAVE, handler);
  return () => window.removeEventListener(CANVAS_EVENTS.REQUEST_SAVE, handler);
}

export function requestComposerReference(shapeId: string) {
  window.dispatchEvent(
    new CustomEvent(CANVAS_EVENTS.REQUEST_COMPOSER_REFERENCE, { detail: shapeId }),
  );
}

export function onComposerReferenceRequest(callback: (shapeId: string) => void) {
  const handler = (event: Event) => callback((event as CustomEvent<string>).detail);
  window.addEventListener(CANVAS_EVENTS.REQUEST_COMPOSER_REFERENCE, handler);
  return () => window.removeEventListener(CANVAS_EVENTS.REQUEST_COMPOSER_REFERENCE, handler);
}

/**
 * Notify that canvas was saved successfully
 */
export function notifyCanvasSaved(requestId?: string) {
  window.dispatchEvent(new CustomEvent(CANVAS_EVENTS.SAVED, { detail: { requestId } }));
}

/**
 * Subscribe to canvas saved events
 * @returns Unsubscribe function
 */
export function onCanvasSaved(callback: (requestId?: string) => void) {
  const handler = (event: Event) => {
    callback((event as CustomEvent<{ requestId?: string }>).detail?.requestId);
  };
  window.addEventListener(CANVAS_EVENTS.SAVED, handler);
  return () => window.removeEventListener(CANVAS_EVENTS.SAVED, handler);
}

/**
 * Notify that canvas save failed
 */
export function notifyCanvasSaveError(error?: Error, requestId?: string) {
  window.dispatchEvent(new CustomEvent(CANVAS_EVENTS.SAVE_ERROR, { detail: { error, requestId } }));
}

/**
 * Subscribe to canvas save error events
 * @returns Unsubscribe function
 */
export function onCanvasSaveError(callback: (error?: Error, requestId?: string) => void) {
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<{ error?: Error; requestId?: string }>).detail;
    callback(detail?.error, detail?.requestId);
  };
  window.addEventListener(CANVAS_EVENTS.SAVE_ERROR, handler);
  return () => window.removeEventListener(CANVAS_EVENTS.SAVE_ERROR, handler);
}
