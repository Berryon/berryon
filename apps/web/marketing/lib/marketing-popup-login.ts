import { useCallback, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";

type Provider = "google";

type PopupLoginOptions = {
  onCancel?: () => void;
  onError?: (error: string) => void;
  onSuccess?: () => void;
  prepareAuth: (signal: AbortSignal) => Promise<void>;
};

const POPUP_WIDTH = 500;
const POPUP_HEIGHT = 620;

export function getResendSecondsRemaining(availableAt: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((availableAt - now) / 1000));
}

export function isCurrentAuthAttempt(
  currentAttempt: number,
  attempt: number,
  signal?: AbortSignal,
): boolean {
  return currentAttempt === attempt && !signal?.aborted;
}

export function isTrustedOAuthCallback(
  event: Pick<MessageEvent, "data" | "origin" | "source">,
  expectedOrigin: string,
  popup: Window | null,
): boolean {
  return (
    event.origin === expectedOrigin &&
    event.data?.type === "oauth-callback" &&
    popup !== null &&
    event.source === popup
  );
}

function isMobileDevice(): boolean {
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
}

export function useMarketingPopupLogin(options: PopupLoginOptions) {
  const { onCancel, onError, onSuccess, prepareAuth } = options;
  const [isLoading, setIsLoading] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const popupRef = useRef<Window | null>(null);
  const checkIntervalRef = useRef<number | null>(null);
  const attemptRef = useRef(0);
  const prepareAbortRef = useRef<AbortController | null>(null);

  const cleanup = useCallback(() => {
    if (checkIntervalRef.current) {
      window.clearInterval(checkIntervalRef.current);
      checkIntervalRef.current = null;
    }
    if (popupRef.current && !popupRef.current.closed) {
      popupRef.current.close();
    }
    popupRef.current = null;
  }, []);

  const invalidateAttempt = useCallback(() => {
    attemptRef.current += 1;
    prepareAbortRef.current?.abort();
    prepareAbortRef.current = null;
    cleanup();
  }, [cleanup]);

  const cancel = useCallback(() => {
    invalidateAttempt();
    onCancel?.();
    setIsLoading(null);
    setError(null);
  }, [invalidateAttempt, onCancel]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthCallback(event, window.location.origin, popupRef.current)) return;
      const { success, error: errorMessage } = event.data || {};

      invalidateAttempt();
      setIsLoading(null);
      if (success) {
        onSuccess?.();
        return;
      }

      const nextError = errorMessage || "Login failed";
      setError(nextError);
      onError?.(nextError);
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [invalidateAttempt, onError, onSuccess]);

  useEffect(() => invalidateAttempt, [invalidateAttempt]);

  const login = useCallback(
    async (provider: Provider) => {
      invalidateAttempt();
      const prepareController = new AbortController();
      prepareAbortRef.current = prepareController;
      const attempt = attemptRef.current;
      setError(null);
      setIsLoading(provider);

      const mobile = isMobileDevice();
      try {
        await prepareAuth(prepareController.signal);
        if (!isCurrentAuthAttempt(attemptRef.current, attempt, prepareController.signal)) return;
        const result = await authClient.signIn.social({
          provider,
          callbackURL: mobile ? window.location.href : `${window.location.origin}/oauth-callback`,
          disableRedirect: true,
          fetchOptions: { signal: prepareController.signal },
        });
        if (!isCurrentAuthAttempt(attemptRef.current, attempt, prepareController.signal)) return;
        if (result.error) throw new Error(result.error.message || "Failed to start login");
        const redirectUrl = result.data?.url;
        if (!redirectUrl) throw new Error("No redirect URL received");
        if (mobile) {
          window.location.href = redirectUrl;
          return;
        }

        const left = window.screenX + (window.outerWidth - POPUP_WIDTH) / 2;
        const top = window.screenY + (window.outerHeight - POPUP_HEIGHT) / 2;
        const popup = window.open(
          redirectUrl,
          "berryon-oauth-popup",
          `width=${POPUP_WIDTH},height=${POPUP_HEIGHT},left=${left},top=${top},toolbar=no,menubar=no,scrollbars=yes,resizable=yes`,
        );
        if (!popup) {
          // A same-tab return needs its own URL; the popup callback closes its window.
          const fallback = await authClient.signIn.social({
            provider,
            callbackURL: window.location.href,
            disableRedirect: true,
            fetchOptions: { signal: prepareController.signal },
          });
          if (!isCurrentAuthAttempt(attemptRef.current, attempt, prepareController.signal)) return;
          if (fallback.error) throw new Error(fallback.error.message || "Failed to start login");
          const fallbackUrl = fallback.data?.url;
          if (!fallbackUrl) throw new Error("No redirect URL received");
          window.location.href = fallbackUrl;
          return;
        }

        popupRef.current = popup;
        checkIntervalRef.current = window.setInterval(() => {
          if (!popup.closed) return;
          cancel();
        }, 500);
      } catch (err) {
        if (attemptRef.current !== attempt) return;
        cleanup();
        const nextError = err instanceof Error ? err.message : "Failed to start login";
        setIsLoading(null);
        setError(nextError);
        onError?.(nextError);
      }
    },
    [cancel, cleanup, invalidateAttempt, onError, prepareAuth],
  );

  return { cancel, error, isLoading, login };
}
