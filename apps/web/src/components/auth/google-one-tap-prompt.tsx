import { env } from "@/env";
import { authClient, useSession } from "@/lib/auth-client";
import { getGoogleOneTapCallbackURL, shouldPromptGoogleOneTap } from "@/lib/google-one-tap";
import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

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

    lastPromptKeyRef.current = callbackURL;

    void authClient.oneTap({ callbackURL }).catch((error) => {
      console.warn("Google One Tap prompt failed", error);
    });
  }, [callbackURL, shouldPrompt]);

  return null;
}
