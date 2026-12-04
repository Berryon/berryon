import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { env } from "@/env";
import { authClient, useSession } from "@/lib/auth-client";
import { getGoogleOneTapCallbackURL, shouldPromptGoogleOneTap } from "@/lib/google-one-tap";

export function GoogleOneTapPrompt() {
  const { data: session, isPending } = useSession();
  const location = useLocation();
  const lastPromptKeyRef = useRef<string | null>(null);
  const callbackURL = getGoogleOneTapCallbackURL(location);
  const shouldPrompt = shouldPromptGoogleOneTap({
    clientId: env.VITE_GOOGLE_CLIENT_ID,
    devMockSession: env.VITE_DEV_MOCK_SESSION,
    hasSession: Boolean(session),
    isPending,
    pathname: location.pathname,
  });

  useEffect(() => {
    if (!shouldPrompt) return;
    if (lastPromptKeyRef.current === callbackURL) return;

    const trigger = () => {
      if (lastPromptKeyRef.current === callbackURL) return;
      lastPromptKeyRef.current = callbackURL;
      void authClient.oneTap({ callbackURL }).catch((error) => {
        console.warn("Google One Tap prompt failed", error);
      });
    };

    if (location.pathname === "/login") {
      trigger();
      return;
    }

    // Keep accounts.google.com/gsi/client off the critical LCP path on public marketing pages.
    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(trigger, { timeout: 3000 });
      return () => window.cancelIdleCallback(idleId);
    }

    const timerId = setTimeout(trigger, 2500);
    return () => clearTimeout(timerId);
  }, [callbackURL, location.pathname, shouldPrompt]);

  return null;
}
