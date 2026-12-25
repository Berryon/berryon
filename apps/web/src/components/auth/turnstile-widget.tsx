import type { GenerationClearanceStatus } from "@repo/shared";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { i18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { fetchWithRequestIntegrity } from "@/lib/request-integrity";
import { cn } from "@/lib/utils";

export const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TURNSTILE_SCRIPT_ID = "cloudflare-turnstile-script";

let turnstileScriptPromise: Promise<void> | null = null;
let generationClearancePromise: Promise<void> | null = null;
let generationClearanceExpiresAt = 0;
const GENERATION_CLEARANCE_EXPIRY_BUFFER_MS = 5_000;
const GENERATION_EXEMPT_TTL_MS = 5 * 60_000;
const SCRIPT_TIMEOUT_MS = 20_000;
const CLEARANCE_REQUEST_TIMEOUT_MS = 15_000;
const GENERATION_CHALLENGE_TIMEOUT_MS = 90_000;

export class GenerationVerificationTimeoutError extends Error {
  constructor() {
    super("Verification timed out. Please try again.");
    this.name = "GenerationVerificationTimeoutError";
  }
}

export class GenerationVerificationError extends Error {
  constructor(readonly code: string) {
    super(
      i18n.t(
        code === "200100"
          ? "common:errors.generationVerificationClock"
          : "common:errors.generationVerificationFailed",
      ),
    );
    this.name = "GenerationVerificationError";
  }
}

type TurnstileRenderOptions = {
  sitekey: string;
  action: string;
  theme: "dark" | "light" | "auto";
  execution: "render" | "execute";
  appearance: "always" | "execute" | "interaction-only";
  size?: "normal" | "flexible" | "compact";
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": (code: string) => void;
  "timeout-callback"?: () => void;
  "refresh-timeout"?: "auto" | "manual" | "never";
  "unsupported-callback": () => void;
};

type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  execute: (container: HTMLElement | string) => void;
  getResponse: (widgetId: string) => string;
  isExpired: (widgetId: string) => boolean;
  remove: (widgetId: string) => void;
  reset: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

type TurnstileWidgetProps = {
  siteKey: string;
  action?: string;
  theme?: TurnstileRenderOptions["theme"];
  execution?: TurnstileRenderOptions["execution"];
  appearance?: TurnstileRenderOptions["appearance"];
  size?: TurnstileRenderOptions["size"];
  onToken?: (token: string) => void;
  onExpire?: () => void;
  onError?: () => void;
  className?: string;
};

export type TurnstileWidgetHandle = {
  execute: () => Promise<string>;
  reset: () => void;
};

type PendingExecution = {
  timeout: number;
  promise: Promise<string>;
  resolve: (token: string) => void;
  reject: (error: Error) => void;
};

function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) {
    return Promise.resolve();
  }

  if (turnstileScriptPromise) {
    return turnstileScriptPromise;
  }

  const existingScript = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
  const script = existingScript ?? document.createElement("script");
  if (!existingScript) {
    script.id = TURNSTILE_SCRIPT_ID;
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
  }

  const scriptPromise = new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
    };
    const onLoad = () => {
      cleanup();
      if (window.turnstile) resolve();
      else reject(new Error("Turnstile failed to load"));
    };
    const onError = () => {
      cleanup();
      reject(new Error("Turnstile failed to load"));
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new GenerationVerificationTimeoutError());
    }, SCRIPT_TIMEOUT_MS);
    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
  });
  const retryablePromise = scriptPromise.catch((error) => {
    if (turnstileScriptPromise === retryablePromise) {
      turnstileScriptPromise = null;
    }
    script.remove();
    throw error;
  });
  turnstileScriptPromise = retryablePromise;

  if (!existingScript) {
    document.head.appendChild(script);
  }

  return retryablePromise;
}

export async function preloadGenerationTurnstile(apiUrl: string) {
  if (hasCachedGenerationClearance()) return;
  const status = await fetchGenerationClearanceStatus(apiUrl);
  if (!status.exempt && status.expiresAt <= Date.now() + GENERATION_CLEARANCE_EXPIRY_BUFFER_MS)
    await loadTurnstileScript();
}

type GenerationClearanceResponse = {
  success?: boolean;
  data?: Partial<GenerationClearanceStatus>;
};

function readGenerationClearanceExpiry(payload: GenerationClearanceResponse): number {
  if (!payload.success || !payload.data?.active || !payload.data.expiresAt) return 0;
  const expiresAt = Date.parse(payload.data.expiresAt);
  return Number.isFinite(expiresAt) ? expiresAt : 0;
}

async function fetchGenerationClearanceStatus(
  apiUrl: string,
  token?: string,
  challengeSignal?: AbortSignal,
) {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(new GenerationVerificationTimeoutError()),
    CLEARANCE_REQUEST_TIMEOUT_MS,
  );
  const abortChallenge = () => controller.abort(challengeSignal?.reason);
  if (challengeSignal?.aborted) abortChallenge();
  else challengeSignal?.addEventListener("abort", abortChallenge, { once: true });
  const signal = controller.signal;
  try {
    const response = await fetchWithRequestIntegrity(new URL("/api/turnstile/generation", apiUrl), {
      credentials: "include",
      signal,
      ...(token ? { method: "POST", headers: { "CF-Turnstile-Response": token } } : {}),
    });
    if (response.status === 401) throw new ApiError("Unauthorized", "UNAUTHORIZED", undefined, 401);
    if (!response.ok) {
      throw new Error(
        token ? "Turnstile verification failed" : "Generation verification status failed",
      );
    }
    const payload = (await response.json()) as GenerationClearanceResponse;
    const expiresAt = readGenerationClearanceExpiry(payload);
    signal.throwIfAborted();
    if (token && !expiresAt) throw new Error("Generation verification failed");
    const exempt = payload.success === true && payload.data?.exempt === true;
    if (exempt) generationClearanceExpiresAt = Date.now() + GENERATION_EXEMPT_TTL_MS;
    return { expiresAt, exempt };
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    throw error;
  } finally {
    clearTimeout(timeout);
    challengeSignal?.removeEventListener("abort", abortChallenge);
  }
}

async function createGenerationClearance(siteKey: string, apiUrl: string) {
  if (!siteKey) throw new Error("Turnstile is not configured");

  await loadTurnstileScript();
  const turnstile = window.turnstile;
  if (!turnstile) throw new Error("Turnstile is not ready");

  const container = document.createElement("div");
  container.className = "fixed left-1/2 top-1/2 z-9999 -translate-x-1/2 -translate-y-1/2";
  document.body.appendChild(container);

  return new Promise<void>((resolve, reject) => {
    let widgetId: string | null = null;
    let settled = false;
    let verifying = false;
    const controller = new AbortController();
    const cleanup = () => {
      clearTimeout(timeout);
      controller.abort();
      // The SDK schedules retries after its callback; remove must cancel that new timer.
      queueMicrotask(() => {
        try {
          if (widgetId) turnstile.remove(widgetId);
        } catch {
          // Removing our container still disposes a widget Cloudflare already removed.
        }
        container.remove();
      });
    };
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const handleTimeout = () => fail(new GenerationVerificationTimeoutError());
    const timeout = setTimeout(handleTimeout, GENERATION_CHALLENGE_TIMEOUT_MS);

    try {
      widgetId = turnstile.render(container, {
        sitekey: siteKey,
        action: "generation",
        theme: "auto",
        execution: "execute",
        appearance: "execute",
        callback: (token) => {
          if (settled || verifying) return;
          if (!token) {
            fail(new Error("Turnstile verification failed"));
            return;
          }
          verifying = true;
          void fetchGenerationClearanceStatus(apiUrl, token, controller.signal)
            .then(({ expiresAt }) => {
              if (!settled) {
                settled = true;
                generationClearanceExpiresAt = expiresAt;
                cleanup();
                resolve();
              }
            })
            .catch((error: Error) => fail(error));
        },
        "expired-callback": () => undefined,
        "error-callback": (code) => fail(new GenerationVerificationError(code)),
        "timeout-callback": handleTimeout,
        "refresh-timeout": "never",
        "unsupported-callback": () => fail(new Error("Turnstile is not supported")),
      });
      if (!settled) turnstile.execute(widgetId);
    } catch (error) {
      fail(error instanceof Error ? error : new Error("Turnstile verification failed"));
    }
  });
}

export function clearGenerationClearanceCache() {
  generationClearanceExpiresAt = 0;
}

function hasCachedGenerationClearance() {
  return Date.now() + GENERATION_CLEARANCE_EXPIRY_BUFFER_MS < generationClearanceExpiresAt;
}

export function ensureGenerationTurnstileClearance(
  siteKey: string,
  apiUrl: string,
  refresh = false,
) {
  if (refresh) clearGenerationClearanceCache();
  if (hasCachedGenerationClearance()) {
    return Promise.resolve();
  }

  if (!generationClearancePromise) {
    generationClearancePromise = (async () => {
      const { expiresAt: serverExpiresAt, exempt } = await fetchGenerationClearanceStatus(apiUrl);
      if (exempt) return;
      if (Date.now() + GENERATION_CLEARANCE_EXPIRY_BUFFER_MS < serverExpiresAt) {
        generationClearanceExpiresAt = serverExpiresAt;
        return;
      }
      await createGenerationClearance(siteKey, apiUrl);
    })().finally(() => {
      generationClearancePromise = null;
    });
  }
  return generationClearancePromise;
}

export const TurnstileWidget = forwardRef<TurnstileWidgetHandle, TurnstileWidgetProps>(
  function TurnstileWidget(
    {
      siteKey,
      action = "signup",
      theme = "dark",
      execution = "render",
      appearance = "always",
      size = "normal",
      onToken,
      onExpire,
      onError,
      className,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const widgetIdRef = useRef<string | null>(null);
    const tokenRef = useRef("");
    const readyPromiseRef = useRef<Promise<string> | null>(null);
    const pendingExecutionRef = useRef<PendingExecution | null>(null);
    const callbacksRef = useRef({ onToken, onExpire, onError });

    // Parent state changes must update callbacks without recreating an in-flight widget.
    useEffect(() => {
      callbacksRef.current = { onToken, onExpire, onError };
    }, [onToken, onExpire, onError]);

    const clearPendingExecution = useCallback(() => {
      const pending = pendingExecutionRef.current;
      if (!pending) return;

      window.clearTimeout(pending.timeout);
      pendingExecutionRef.current = null;
    }, []);

    const rejectPendingExecution = useCallback(
      (message: string) => {
        const pending = pendingExecutionRef.current;
        if (!pending) return;

        pending.reject(new Error(message));
        clearPendingExecution();
      },
      [clearPendingExecution],
    );

    const reset = useCallback(() => {
      rejectPendingExecution("Turnstile verification reset");
      tokenRef.current = "";
      const widgetId = widgetIdRef.current;
      if (widgetId && window.turnstile) {
        try {
          window.turnstile.reset(widgetId);
        } catch {
          /* Already removed. */
        }
      }
    }, [rejectPendingExecution]);

    const handleToken = useCallback(
      (token: string) => {
        tokenRef.current = token;
        callbacksRef.current.onToken?.(token);

        const pending = pendingExecutionRef.current;
        if (pending) {
          pending.resolve(token);
          clearPendingExecution();
        }
      },
      [clearPendingExecution],
    );

    const handleExpire = useCallback(() => {
      tokenRef.current = "";
      callbacksRef.current.onExpire?.();
    }, []);

    const handleFailure = useCallback(() => {
      tokenRef.current = "";
      rejectPendingExecution("Turnstile verification failed");
      callbacksRef.current.onError?.();
    }, [rejectPendingExecution]);

    const renderTurnstile = useCallback(async () => {
      const container = containerRef.current;
      if (!container || !siteKey) {
        throw new Error("Turnstile is not ready");
      }

      await loadTurnstileScript();

      if (containerRef.current !== container) {
        throw new Error("Turnstile is not ready");
      }

      if (!window.turnstile) {
        throw new Error("Turnstile failed to load");
      }

      if (widgetIdRef.current) {
        return widgetIdRef.current;
      }

      widgetIdRef.current = window.turnstile.render(container, {
        sitekey: siteKey,
        action,
        theme,
        execution,
        appearance,
        size,
        callback: handleToken,
        "expired-callback": handleExpire,
        "error-callback": handleFailure,
        "unsupported-callback": handleFailure,
      });

      return widgetIdRef.current;
    }, [
      action,
      appearance,
      execution,
      handleExpire,
      handleFailure,
      handleToken,
      siteKey,
      size,
      theme,
    ]);

    useEffect(() => {
      const readyPromise = renderTurnstile();
      readyPromiseRef.current = readyPromise;
      void readyPromise.catch(() => {
        if (readyPromiseRef.current === readyPromise) {
          readyPromiseRef.current = null;
          callbacksRef.current.onError?.();
        }
      });

      return () => {
        rejectPendingExecution("Turnstile verification cancelled");
        if (widgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            /* Already removed. */
          }
          widgetIdRef.current = null;
        }
        tokenRef.current = "";
        readyPromiseRef.current = null;
      };
    }, [rejectPendingExecution, renderTurnstile]);

    useImperativeHandle(
      ref,
      () => ({
        execute: async () => {
          const widgetId = await (readyPromiseRef.current ?? renderTurnstile());
          if (!window.turnstile) {
            throw new Error("Turnstile failed to load");
          }

          const existingToken = window.turnstile.getResponse(widgetId);
          if (existingToken && !window.turnstile.isExpired(widgetId)) {
            tokenRef.current = existingToken;
            return existingToken;
          }

          if (pendingExecutionRef.current) {
            return pendingExecutionRef.current.promise;
          }

          let resolvePending!: (token: string) => void;
          let rejectPending!: (error: Error) => void;
          const promise = new Promise<string>((resolve, reject) => {
            resolvePending = resolve;
            rejectPending = reject;
          });

          pendingExecutionRef.current = {
            timeout: window.setTimeout(
              () => rejectPendingExecution("Turnstile verification timed out"),
              30_000,
            ),
            promise,
            resolve: resolvePending,
            reject: rejectPending,
          };

          try {
            const container = containerRef.current;
            if (!container) {
              throw new Error("Turnstile is not ready");
            }
            window.turnstile.execute(container);
          } catch (error) {
            clearPendingExecution();
            throw error;
          }

          return promise;
        },
        reset,
      }),
      [clearPendingExecution, rejectPendingExecution, renderTurnstile, reset],
    );

    return (
      <div
        className={cn(
          "min-h-[65px] w-full overflow-visible rounded-md border border-border bg-background p-2",
          className,
        )}
        ref={containerRef}
      />
    );
  },
);
