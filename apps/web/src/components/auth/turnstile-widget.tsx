import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { cn } from "@/lib/utils";

const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TURNSTILE_SCRIPT_ID = "cloudflare-turnstile-script";

let turnstileScriptPromise: Promise<void> | null = null;
let generationClearancePromise: Promise<void> | null = null;
let generationClearanceExpiresAt = 0;
const GENERATION_CLEARANCE_EXPIRY_BUFFER_MS = 5_000;

type TurnstileRenderOptions = {
  sitekey: string;
  action: string;
  theme: "dark" | "light" | "auto";
  execution: "render" | "execute";
  appearance: "always" | "execute" | "interaction-only";
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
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
  onToken: (token: string) => void;
  onExpire: () => void;
  onError: () => void;
  className?: string;
};

export type TurnstileWidgetHandle = {
  execute: () => Promise<string>;
  reset: () => void;
};

type PendingExecution = {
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
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("Turnstile failed to load")), {
      once: true,
    });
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

export function preloadGenerationTurnstile() {
  return loadTurnstileScript();
}

type GenerationClearanceResponse = {
  success?: boolean;
  data?: {
    active?: boolean;
    expiresAt?: string | null;
  };
};

function readGenerationClearanceExpiry(payload: GenerationClearanceResponse): number {
  if (!payload.success || !payload.data?.active || !payload.data.expiresAt) return 0;
  const expiresAt = Date.parse(payload.data.expiresAt);
  return Number.isFinite(expiresAt) ? expiresAt : 0;
}

async function fetchGenerationClearanceExpiry(apiUrl: string) {
  const response = await fetch(new URL("/api/turnstile/generation", apiUrl), {
    credentials: "include",
  });
  if (!response.ok) throw new Error("Generation verification status failed");
  return readGenerationClearanceExpiry((await response.json()) as GenerationClearanceResponse);
}

async function verifyGenerationToken(apiUrl: string, token: string) {
  const response = await fetch(new URL("/api/turnstile/generation", apiUrl), {
    method: "POST",
    credentials: "include",
    headers: { "CF-Turnstile-Response": token },
  });
  if (!response.ok) throw new Error("Turnstile verification failed");
  const expiresAt = readGenerationClearanceExpiry(
    (await response.json()) as GenerationClearanceResponse,
  );
  if (!expiresAt) throw new Error("Generation verification failed");
  return expiresAt;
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
    let verified = false;
    const cleanup = () => {
      if (widgetId) turnstile.remove(widgetId);
      container.remove();
    };
    const fail = (message: string) => {
      cleanup();
      reject(new Error(message));
    };

    widgetId = turnstile.render(container, {
      sitekey: siteKey,
      action: "generation",
      theme: "auto",
      execution: "execute",
      appearance: "interaction-only",
      callback: (token) => {
        void verifyGenerationToken(apiUrl, token)
          .then((expiresAt) => {
            if (!verified) {
              verified = true;
              generationClearanceExpiresAt = expiresAt;
              cleanup();
              resolve();
            }
          })
          .catch(() => fail("Turnstile verification failed"));
      },
      "expired-callback": () => undefined,
      "error-callback": () => fail("Turnstile verification failed"),
      "unsupported-callback": () => fail("Turnstile is not supported"),
    });
    turnstile.execute(widgetId);
  });
}

export function ensureGenerationTurnstileClearance(
  siteKey: string,
  apiUrl: string,
  refresh = false,
) {
  if (refresh) generationClearanceExpiresAt = 0;
  if (Date.now() + GENERATION_CLEARANCE_EXPIRY_BUFFER_MS < generationClearanceExpiresAt) {
    return Promise.resolve();
  }

  if (!generationClearancePromise) {
    generationClearancePromise = (async () => {
      const serverExpiresAt = await fetchGenerationClearanceExpiry(apiUrl);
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
        window.turnstile.reset(widgetId);
      }
    }, [rejectPendingExecution]);

    const handleToken = useCallback(
      (token: string) => {
        tokenRef.current = token;
        callbacksRef.current.onToken(token);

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
      callbacksRef.current.onExpire();
    }, []);

    const handleFailure = useCallback(() => {
      tokenRef.current = "";
      rejectPendingExecution("Turnstile verification failed");
      callbacksRef.current.onError();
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
        callback: handleToken,
        "expired-callback": handleExpire,
        "error-callback": handleFailure,
        "unsupported-callback": handleFailure,
      });

      return widgetIdRef.current;
    }, [action, appearance, execution, handleExpire, handleFailure, handleToken, siteKey, theme]);

    useEffect(() => {
      const readyPromise = renderTurnstile();
      readyPromiseRef.current = readyPromise;
      void readyPromise.catch(() => {
        if (readyPromiseRef.current === readyPromise) {
          readyPromiseRef.current = null;
        }
      });

      return () => {
        rejectPendingExecution("Turnstile verification cancelled");
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.remove(widgetIdRef.current);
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
      [clearPendingExecution, renderTurnstile, reset],
    );

    return (
      <div
        className={cn(
          "flex min-h-[65px] justify-center rounded-md border border-border bg-background p-2",
          className,
        )}
        ref={containerRef}
      />
    );
  },
);
