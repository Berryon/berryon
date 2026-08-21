import { cn } from "@/lib/utils";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from "react";

const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TURNSTILE_SCRIPT_ID = "cloudflare-turnstile-script";
const TURNSTILE_EXECUTE_TIMEOUT_MS = 20_000;

let turnstileScriptPromise: Promise<void> | null = null;

type TurnstileRenderOptions = {
  sitekey: string;
  action: string;
  theme: "dark" | "light" | "auto";
  execution: "render" | "execute";
  appearance: "always" | "execute" | "interaction-only";
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
  "timeout-callback": () => void;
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
  timeoutId: number;
};

function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) {
    return Promise.resolve();
  }

  if (turnstileScriptPromise) {
    return turnstileScriptPromise;
  }

  const existingScript = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;

  if (existingScript) {
    turnstileScriptPromise = new Promise((resolve, reject) => {
      existingScript.addEventListener("load", () => resolve(), { once: true });
      existingScript.addEventListener(
        "error",
        () => reject(new Error("Turnstile failed to load")),
        {
          once: true,
        },
      );
    });
    return turnstileScriptPromise;
  }

  turnstileScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.id = TURNSTILE_SCRIPT_ID;
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Turnstile failed to load"));
    document.head.appendChild(script);
  });
  return turnstileScriptPromise;
}

export async function executeTurnstileOnce(siteKey: string, action: string) {
  if (!siteKey) return undefined;

  await loadTurnstileScript();
  const turnstile = window.turnstile;
  if (!turnstile) throw new Error("Turnstile is not ready");

  const container = document.createElement("div");
  container.className = "fixed bottom-4 right-4 z-[9999]";
  document.body.appendChild(container);

  return new Promise<string>((resolve, reject) => {
    let widgetId: string | null = null;
    const cleanup = () => {
      window.clearTimeout(timeoutId);
      if (widgetId) turnstile.remove(widgetId);
      container.remove();
    };
    const fail = (message: string) => {
      cleanup();
      reject(new Error(message));
    };
    const timeoutId = window.setTimeout(
      () => fail("Turnstile verification timed out"),
      TURNSTILE_EXECUTE_TIMEOUT_MS,
    );

    widgetId = turnstile.render(container, {
      sitekey: siteKey,
      action,
      theme: "auto",
      execution: "execute",
      appearance: "interaction-only",
      callback: (token) => {
        cleanup();
        resolve(token);
      },
      "expired-callback": () => fail("Turnstile verification expired"),
      "error-callback": () => fail("Turnstile verification failed"),
      "timeout-callback": () => fail("Turnstile verification timed out"),
      "unsupported-callback": () => fail("Turnstile is not supported"),
    });
    turnstile.execute(widgetId);
  });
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

    const clearPendingExecution = useCallback(() => {
      const pending = pendingExecutionRef.current;
      if (!pending) return;

      window.clearTimeout(pending.timeoutId);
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
      tokenRef.current = "";
      const widgetId = widgetIdRef.current;
      if (widgetId && window.turnstile) {
        window.turnstile.reset(widgetId);
      }
    }, []);

    const handleToken = useCallback(
      (token: string) => {
        tokenRef.current = token;
        onToken(token);

        const pending = pendingExecutionRef.current;
        if (pending) {
          pending.resolve(token);
          clearPendingExecution();
        }
      },
      [clearPendingExecution, onToken],
    );

    const handleExpire = useCallback(() => {
      tokenRef.current = "";
      onExpire();
    }, [onExpire]);

    const handleFailure = useCallback(() => {
      tokenRef.current = "";
      rejectPendingExecution("Turnstile verification failed");
      onError();
    }, [onError, rejectPendingExecution]);

    const renderTurnstile = useCallback(async () => {
      const container = containerRef.current;
      if (!container || !siteKey) {
        throw new Error("Turnstile is not ready");
      }

      await loadTurnstileScript();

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
        "timeout-callback": handleFailure,
        "unsupported-callback": handleFailure,
      });

      return widgetIdRef.current;
    }, [action, appearance, execution, handleExpire, handleFailure, handleToken, siteKey, theme]);

    useEffect(() => {
      let cancelled = false;

      readyPromiseRef.current = renderTurnstile().catch((error) => {
        if (!cancelled) {
          onError();
        }
        throw error;
      });

      return () => {
        cancelled = true;
        clearPendingExecution();
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }
        tokenRef.current = "";
        readyPromiseRef.current = null;
      };
    }, [clearPendingExecution, onError, renderTurnstile]);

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
          const timeoutId = window.setTimeout(() => {
            rejectPendingExecution("Turnstile verification timed out");
            onError();
          }, TURNSTILE_EXECUTE_TIMEOUT_MS);

          pendingExecutionRef.current = {
            promise,
            resolve: resolvePending,
            reject: rejectPending,
            timeoutId,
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
      [clearPendingExecution, onError, rejectPendingExecution, renderTurnstile, reset],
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
