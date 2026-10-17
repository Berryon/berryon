import {
  CheckCircleIcon,
  SignInIcon,
  SpinnerGapIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { FormEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { TurnstileWidget, type TurnstileWidgetHandle } from "@/components/auth/turnstile-widget";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { env } from "@/env";
import { ApiError, api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import {
  getResendSecondsRemaining,
  isCurrentAuthAttempt,
  useMarketingPopupLogin,
} from "../../lib/marketing-popup-login";

type Props = {
  copy: MarketingAuthModalCopy;
  onAuthenticated: () => Promise<void> | void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type EmailState = "idle" | "resending" | "sending" | "sent" | "verifying";

const RESEND_COOLDOWN_SECONDS = 30;

export type MarketingAuthModalCopy = {
  alreadySignedIn: string;
  body: string;
  code: string;
  codePlaceholder: string;
  closeLogin: string;
  continueWithGoogle: string;
  connectingGoogle: string;
  email: string;
  emailPlaceholder: string;
  resendCode: string;
  resendingCode: string;
  sendCode: string;
  sendingCode: string;
  sendFailed: string;
  sent: string;
  separator: string;
  title: string;
  unsupportedEmailDomain: string;
  verificationFailed: string;
  verificationCheckFailed: string;
  verificationRequired: string;
  verificationPending: string;
  verificationReady: string;
  verificationExpired: string;
  verificationRetry: string;
  verificationUnavailable: string;
  verifyCode: string;
};

export function MarketingAuthModal({ copy, onAuthenticated, onOpenChange, open }: Props) {
  const [email, setEmail] = useState("");
  const [emailState, setEmailState] = useState<EmailState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [verificationState, setVerificationState] = useState<
    "pending" | "ready" | "failed" | "expired"
  >("pending");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [resendAvailableAt, setResendAvailableAt] = useState<number | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);
  const authAttemptRef = useRef(0);
  const emailAbortRef = useRef<AbortController | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle | null>(null);
  const turnstileTokenRef = useRef("");
  const openRef = useRef(open);
  openRef.current = open;
  const turnstileSiteKey = env.VITE_TURNSTILE_SITE_KEY.trim();

  const resetTurnstile = useCallback(() => {
    turnstileTokenRef.current = "";
    setVerificationState("pending");
    turnstileRef.current?.reset();
  }, []);

  const retryTurnstile = useCallback(() => {
    turnstileTokenRef.current = "";
    setVerificationState("pending");
    setError(null);
    setTurnstileResetKey((key) => key + 1);
  }, []);

  const handleTurnstileToken = useCallback((token: string) => {
    if (!openRef.current) return;
    turnstileTokenRef.current = token.trim();
    setVerificationState(token.trim() ? "ready" : "failed");
  }, []);

  const handleTurnstileError = useCallback(() => {
    turnstileTokenRef.current = "";
    setVerificationState("failed");
  }, []);

  const handleTurnstileExpire = useCallback(() => {
    turnstileTokenRef.current = "";
    setVerificationState("expired");
  }, []);

  const prepareAuth = useCallback(
    async (signupEmail?: string, signal?: AbortSignal) => {
      if (signal?.aborted) throw new DOMException("The operation was aborted", "AbortError");

      const turnstileToken = turnstileTokenRef.current;
      if (!openRef.current || !turnstileSiteKey || !turnstileToken) {
        throw new Error(turnstileSiteKey ? copy.verificationPending : copy.verificationUnavailable);
      }
      // Clear synchronously: one verified token can prepare only one auth attempt.
      turnstileTokenRef.current = "";
      setVerificationState("pending");
      let serverVerificationFailed = false;
      try {
        const response = await api.api["signup-rewards"].prepare.$post(
          {
            json: {
              ...(signupEmail ? { email: signupEmail } : {}),
              turnstileToken,
            },
          },
          { init: { signal } },
        );
        const result = await response.json();
        if (signal?.aborted) throw new DOMException("The operation was aborted", "AbortError");
        if (!result.success || result.data?.turnstileVerified !== true) {
          serverVerificationFailed = true;
          throw new Error(copy.verificationCheckFailed);
        }
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.code === "EMAIL_DOMAIN_NOT_ALLOWED") {
            throw new Error(copy.unsupportedEmailDomain);
          }
          throw new Error(copy.verificationFailed);
        }
        throw err;
      } finally {
        if (!signal?.aborted) {
          resetTurnstile();
          if (serverVerificationFailed) setVerificationState("failed");
        }
      }
    },
    [
      copy.unsupportedEmailDomain,
      copy.verificationFailed,
      copy.verificationCheckFailed,
      copy.verificationPending,
      copy.verificationUnavailable,
      resetTurnstile,
      turnstileSiteKey,
    ],
  );

  const prepareGoogleAuth = useCallback(
    (signal: AbortSignal) => prepareAuth(undefined, signal),
    [prepareAuth],
  );

  const cancelEmailAuth = useCallback(() => {
    authAttemptRef.current += 1;
    emailAbortRef.current?.abort();
    emailAbortRef.current = null;
  }, []);

  useEffect(() => cancelEmailAuth, [cancelEmailAuth]);

  const handleAuthenticated = useCallback(
    async (attempt?: number) => {
      await onAuthenticated();
      if (attempt !== undefined && !isCurrentAuthAttempt(authAttemptRef.current, attempt)) return;
      onOpenChange(false);
    },
    [onAuthenticated, onOpenChange],
  );

  const popupLogin = useMarketingPopupLogin({
    onCancel: resetTurnstile,
    onError: setError,
    onSuccess: () => void handleAuthenticated(),
    prepareAuth: prepareGoogleAuth,
  });

  useEffect(() => {
    if (resendAvailableAt === null) {
      setResendSeconds(0);
      return;
    }
    const updateCountdown = () => {
      setResendSeconds(getResendSecondsRemaining(resendAvailableAt));
    };
    updateCountdown();
    if (getResendSecondsRemaining(resendAvailableAt) === 0) return;
    const interval = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(interval);
  }, [resendAvailableAt]);

  useEffect(() => {
    if (open) return;
    cancelEmailAuth();
    popupLogin.cancel();
    setEmailState("idle");
    setError(null);
    setOtpCode("");
    turnstileTokenRef.current = "";
    setVerificationState("pending");
    setResendAvailableAt(null);
  }, [cancelEmailAuth, open, popupLogin.cancel]);

  const isGoogleLoading = popupLogin.isLoading === "google";
  const isEmailLoading =
    emailState === "sending" || emailState === "resending" || emailState === "verifying";
  const isBusy = isGoogleLoading || isEmailLoading;
  const verificationReady = Boolean(turnstileSiteKey) && verificationState === "ready";
  const resendDisabled =
    isBusy ||
    !verificationReady ||
    (resendAvailableAt !== null && getResendSecondsRemaining(resendAvailableAt) > 0);

  let verificationStatus = {
    pending: copy.verificationPending,
    ready: copy.verificationReady,
    failed: copy.verificationCheckFailed,
    expired: copy.verificationExpired,
  }[verificationState];
  if (!turnstileSiteKey) verificationStatus = copy.verificationUnavailable;
  else if (isGoogleLoading) verificationStatus = copy.connectingGoogle;
  else if (emailState === "sending") verificationStatus = copy.sendingCode;
  else if (emailState === "resending") verificationStatus = copy.resendingCode;

  const sendOtp = async (isResend = false) => {
    const trimmedEmail = email.trim();
    if (
      !openRef.current ||
      isBusy ||
      !turnstileSiteKey ||
      !turnstileTokenRef.current ||
      !trimmedEmail
    )
      return;
    if (isResend && resendAvailableAt !== null && getResendSecondsRemaining(resendAvailableAt) > 0)
      return;
    const attempt = authAttemptRef.current + 1;
    authAttemptRef.current = attempt;
    emailAbortRef.current?.abort();
    const controller = new AbortController();
    emailAbortRef.current = controller;

    setError(null);
    setEmailState(isResend ? "resending" : "sending");
    try {
      await prepareAuth(trimmedEmail, controller.signal);
      if (!isCurrentAuthAttempt(authAttemptRef.current, attempt, controller.signal)) return;
      const result = await authClient.emailOtp.sendVerificationOtp({
        email: trimmedEmail,
        type: "sign-in",
        fetchOptions: { signal: controller.signal },
      });
      if (!isCurrentAuthAttempt(authAttemptRef.current, attempt, controller.signal)) return;
      if (result.error) {
        setError(result.error.message || copy.sendFailed);
        setEmailState(isResend ? "sent" : "idle");
        return;
      }
      setOtpCode("");
      setEmailState("sent");
      setResendAvailableAt(Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
    } catch (err) {
      if (!isCurrentAuthAttempt(authAttemptRef.current, attempt, controller.signal)) return;
      setError(err instanceof Error ? err.message : copy.sendFailed);
      setEmailState(isResend ? "sent" : "idle");
    } finally {
      if (emailAbortRef.current === controller) emailAbortRef.current = null;
    }
  };

  const handleSendOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await sendOtp();
  };

  const handleVerifyOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!openRef.current || isBusy || emailState !== "sent" || otpCode.length !== 6) return;
    const attempt = authAttemptRef.current + 1;
    authAttemptRef.current = attempt;
    emailAbortRef.current?.abort();
    const controller = new AbortController();
    emailAbortRef.current = controller;

    setError(null);
    setEmailState("verifying");
    try {
      const result = await authClient.signIn.emailOtp({
        email: email.trim(),
        otp: otpCode,
        fetchOptions: { signal: controller.signal },
      });
      if (!isCurrentAuthAttempt(authAttemptRef.current, attempt, controller.signal)) return;
      if (result.error) {
        setError(result.error.message || copy.verificationFailed);
        setEmailState("sent");
        return;
      }
      await handleAuthenticated(attempt);
    } catch (err) {
      if (!isCurrentAuthAttempt(authAttemptRef.current, attempt, controller.signal)) return;
      setError(err instanceof Error ? err.message : copy.verificationFailed);
      setEmailState("sent");
    } finally {
      if (emailAbortRef.current === controller) emailAbortRef.current = null;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="marketing-auth-description"
        aria-labelledby="marketing-auth-title"
        className="max-h-[calc(100dvh-3rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border-border bg-card/95 p-6 text-card-foreground shadow-[0_34px_110px_rgba(0,0,0,0.72)] sm:max-h-[calc(100dvh-10rem)]"
        hideCloseButton
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-background text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <SignInIcon className="h-4 w-4" />
            </div>
            <DialogTitle id="marketing-auth-title" className="font-serif text-2xl leading-tight">
              {copy.title}
            </DialogTitle>
            <DialogDescription
              id="marketing-auth-description"
              className="mt-2 text-foreground/70 text-sm leading-6"
            >
              {copy.body}
            </DialogDescription>
          </div>
          <DialogClose asChild>
            <button
              aria-label={copy.closeLogin}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-foreground/55 transition-colors hover:bg-muted/55 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/35 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              type="button"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </DialogClose>
        </div>

        <div className="mt-6 rounded-lg border border-border bg-background p-3">
          <p className="text-foreground/70 text-xs leading-5">{copy.verificationRequired}</p>
          <div
            aria-live="polite"
            role="status"
            className="mt-2 flex items-start gap-2 text-sm leading-5"
          >
            {verificationReady ? <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0" /> : null}
            {turnstileSiteKey && verificationState === "pending" ? (
              <SpinnerGapIcon className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
            ) : null}
            {verificationStatus}
          </div>
          {turnstileSiteKey &&
          (verificationState === "failed" || verificationState === "expired") ? (
            <button
              className="mt-2 text-sm underline underline-offset-4 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/35"
              onClick={retryTurnstile}
              type="button"
            >
              {copy.verificationRetry}
            </button>
          ) : null}
          {open && turnstileSiteKey ? (
            <TurnstileWidget
              ref={turnstileRef}
              key={turnstileResetKey}
              siteKey={turnstileSiteKey}
              action="signup"
              theme="light"
              size="compact"
              execution="render"
              appearance="interaction-only"
              onToken={handleTurnstileToken}
              onExpire={handleTurnstileExpire}
              onError={handleTurnstileError}
              className="mt-2 min-h-0 border-0 bg-transparent p-0"
            />
          ) : null}
        </div>

        <button
          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 font-semibold text-primary-foreground text-sm transition hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/45 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-60"
          aria-busy={isGoogleLoading}
          disabled={isBusy || !verificationReady}
          onClick={() => {
            if (openRef.current && !isBusy && turnstileSiteKey && turnstileTokenRef.current) {
              void popupLogin.login("google");
            }
          }}
          type="button"
        >
          {isGoogleLoading ? <SpinnerGapIcon className="h-4 w-4 animate-spin" /> : null}
          {isGoogleLoading ? copy.connectingGoogle : copy.continueWithGoogle}
        </button>

        <div className="my-5 flex items-center gap-3 text-foreground/50 text-xs">
          <span className="h-px flex-1 bg-border" />
          {copy.separator}
          <span className="h-px flex-1 bg-border" />
        </div>

        {emailState === "sent" || emailState === "resending" || emailState === "verifying" ? (
          <form aria-busy={isEmailLoading} className="grid gap-3" onSubmit={handleVerifyOtp}>
            <p className="rounded-lg border border-border bg-background p-3 text-foreground text-sm leading-6">
              {copy.sent}
            </p>
            <label className="font-medium text-foreground text-sm" htmlFor="marketing-auth-code">
              {copy.code}
            </label>
            <input
              autoComplete="one-time-code"
              className="h-11 rounded-lg border border-input bg-background px-3 text-foreground text-sm outline-hidden placeholder:text-foreground/45 focus-visible:ring-2 focus-visible:ring-foreground/35 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              disabled={isBusy}
              id="marketing-auth-code"
              inputMode="numeric"
              maxLength={6}
              onChange={(event) =>
                setOtpCode(event.currentTarget.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder={copy.codePlaceholder}
              value={otpCode}
            />
            <button
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 font-semibold text-foreground text-sm transition hover:bg-muted/55 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/35 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isBusy || otpCode.length !== 6}
              type="submit"
            >
              {emailState === "verifying" ? (
                <SpinnerGapIcon className="h-4 w-4 animate-spin" />
              ) : null}
              {copy.verifyCode}
            </button>
            <button
              className="text-foreground/60 text-xs underline-offset-4 transition-colors hover:text-foreground hover:underline disabled:opacity-60"
              disabled={resendDisabled}
              onClick={() => void sendOtp(true)}
              type="button"
            >
              {emailState === "resending" ? (
                <SpinnerGapIcon className="mr-1 inline h-3.5 w-3.5 animate-spin" />
              ) : null}
              {emailState === "resending" ? copy.resendingCode : null}
              {emailState !== "resending" &&
                (resendSeconds > 0 ? `${copy.resendCode} (${resendSeconds}s)` : copy.resendCode)}
            </button>
          </form>
        ) : (
          <form aria-busy={isEmailLoading} className="grid gap-3" onSubmit={handleSendOtp}>
            <label className="font-medium text-foreground text-sm" htmlFor="marketing-auth-email">
              {copy.email}
            </label>
            <input
              className="h-11 rounded-lg border border-input bg-background px-3 text-foreground text-sm outline-hidden placeholder:text-foreground/45 focus-visible:ring-2 focus-visible:ring-foreground/35 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              disabled={isBusy}
              id="marketing-auth-email"
              onChange={(event) => setEmail(event.currentTarget.value)}
              placeholder={copy.emailPlaceholder}
              type="email"
              value={email}
            />
            <button
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 font-semibold text-foreground text-sm transition hover:bg-muted/55 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/35 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isBusy || !verificationReady || !email.trim()}
              type="submit"
            >
              {isEmailLoading ? <SpinnerGapIcon className="h-4 w-4 animate-spin" /> : null}
              {emailState === "sending" ? copy.sendingCode : copy.sendCode}
            </button>
          </form>
        )}

        {error || popupLogin.error ? (
          <p className="mt-4 flex items-start gap-2 text-destructive text-sm leading-6">
            <WarningCircleIcon className="mt-1 h-4 w-4 shrink-0" />
            {error || popupLogin.error}
          </p>
        ) : null}

        <button
          className="mt-4 text-foreground/60 text-xs underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/35 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          onClick={() => void handleAuthenticated()}
          type="button"
        >
          {copy.alreadySignedIn}
        </button>
      </DialogContent>
    </Dialog>
  );
}
