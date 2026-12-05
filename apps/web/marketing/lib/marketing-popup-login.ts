import { useCallback, useEffect, useRef, useState } from "react";
import { trackLoginTiming } from "@/components/auth/email-otp-send";
import { authClient } from "@/lib/auth-client";
import { parseOAuthErrorCode } from "@/lib/oauth-error";

type Provider = "google" | "discord";

type PopupLoginOptions = {
  onError?: (error: string) => void;
  onSuccess?: () => void;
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
  const { onError, onSuccess } = options;
  const [isLoading, setIsLoading] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const popupRef = useRef<Window | null>(null);
  const checkIntervalRef = useRef<number | null>(null);
  const attemptRef = useRef(0);
  const oauthAbortRef = useRef<AbortController | null>(null);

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
    oauthAbortRef.current?.abort();
    oauthAbortRef.current = null;
    cleanup();
  }, [cleanup]);

  const cancel = useCallback(() => {
    invalidateAttempt();
    setIsLoading(null);
    setError(null);
  }, [invalidateAttempt]);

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

      if (parseOAuthErrorCode(errorMessage) === "cancelled") {
        setError(null);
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
      if (oauthAbortRef.current) return;
      invalidateAttempt();
      const controller = new AbortController();
      oauthAbortRef.current = controller;
      const attempt = attemptRef.current;
      setError(null);
      setIsLoading(provider);

      const start = performance.now();
      try {
        let popup: Window | null = null;
        if (!isMobileDevice()) {
          const left = window.screenX + (window.outerWidth - POPUP_WIDTH) / 2;
          const top = window.screenY + (window.outerHeight - POPUP_HEIGHT) / 2;
          popup = window.open(
            "about:blank",
            "berryon-oauth-popup",
            `width=${POPUP_WIDTH},height=${POPUP_HEIGHT},left=${left},top=${top},toolbar=no,menubar=no,scrollbars=yes,resizable=yes`,
          );
          if (popup?.closed) popup = null;
          popupRef.current = popup;
        }
        const callbackTarget = popup
          ? `${window.location.origin}/oauth-callback`
          : window.location.href;
        const result = await authClient.signIn.social({
          provider,
          callbackURL: callbackTarget,
          errorCallbackURL: popup
            ? callbackTarget
            : `${window.location.origin}/login?returnTo=${encodeURIComponent(
                window.location.href.slice(window.location.origin.length),
              )}`,
          disableRedirect: true,
          fetchOptions: { signal: controller.signal },
        });
        if (!isCurrentAuthAttempt(attemptRef.current, attempt, controller.signal)) return;
        if (result.error) throw new Error(result.error.message || "Failed to start login");
        const redirectUrl = result.data?.url;
        if (!redirectUrl) throw new Error("No redirect URL received");
        if (!popup) {
          trackLoginTiming(`${provider}_navigation`, "marketing_modal", start, provider);
          window.location.assign(redirectUrl);
          return;
        }
        if (popup.closed) {
          cancel();
          return;
        }
        popup.location.replace(redirectUrl);
        trackLoginTiming(`${provider}_navigation`, "marketing_modal", start, provider);
        checkIntervalRef.current = window.setInterval(() => {
          if (!popup.closed) return;
          cancel();
        }, 500);
      } catch (err) {
        if (attemptRef.current !== attempt) return;
        oauthAbortRef.current = null;
        cleanup();
        const nextError = err instanceof Error ? err.message : "Failed to start login";
        setIsLoading(null);
        setError(nextError);
        onError?.(nextError);
      }
    },
    [cancel, cleanup, invalidateAttempt, onError],
  );

  return { cancel, error, isLoading, login };
}
