import { SignInIcon, SpinnerGapIcon, WarningCircleIcon, XIcon } from "@phosphor-icons/react";
import type { FormEvent } from "react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { getOtpErrorKey, normalizeOtpCode, OTP_CODE_LENGTH } from "@/components/auth/otp-code";
import { TurnstileWidget, type TurnstileWidgetHandle } from "@/components/auth/turnstile-widget";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { env } from "@/env";
import { ApiError, quietApi } from "@/lib/api";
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
  invalidCode: string;
  invalidEmail: string;
  requestNewCode: string;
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
  verificationExpired: string;
  verificationRetry: string;
  verificationUnavailable: string;
  verifyCode: string;
};

export function MarketingAuthModal({ copy, onAuthenticated, onOpenChange, open }: Props) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [emailState, setEmailState] = useState<EmailState>("idle");
  const [error, setError] = useState<{ message: string; field?: "email" | "otp" } | null>(null);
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
        throw new Error(
          turnstileSiteKey ? copy.verificationCheckFailed : copy.verificationUnavailable,
        );
      }
      // Clear synchronously: one verified token can prepare only one auth attempt.
      turnstileTokenRef.current = "";
      setVerificationState("pending");
      let serverVerificationFailed = false;
      try {
        const response = await quietApi.api["signup-rewards"].prepare.$post(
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
          if (err.code === "EMAIL_DOMAIN_NOT_ALLOWED") throw err;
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
      copy.verificationFailed,
      copy.verificationCheckFailed,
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

  const handlePopupError = useCallback((message: string) => setError({ message }), []);
  const popupLogin = useMarketingPopupLogin({
    onCancel: resetTurnstile,
    onError: handlePopupError,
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

  const verificationIssue = !turnstileSiteKey
    ? copy.verificationUnavailable
    : verificationState === "failed"
      ? copy.verificationCheckFailed
      : verificationState === "expired"
        ? copy.verificationExpired
        : null;
  const visibleError = error?.message === verificationIssue ? null : error?.message;
  const emailInvalid = error?.field === "email";
  const otpInvalid = error?.field === "otp";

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
        if (result.error.code === "INVALID_EMAIL" && !isResend) {
          setError({ field: "email", message: copy.invalidEmail });
        } else {
          setError({ message: result.error.message || copy.sendFailed });
        }
        setEmailState(isResend ? "sent" : "idle");
        return;
      }
      setOtpCode("");
      setEmailState("sent");
      setResendAvailableAt(Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
    } catch (err) {
      if (!isCurrentAuthAttempt(authAttemptRef.current, attempt, controller.signal)) return;
      if (err instanceof ApiError && err.code === "EMAIL_DOMAIN_NOT_ALLOWED") {
        setError({ field: "email", message: copy.unsupportedEmailDomain });
      } else {
        setError({ message: err instanceof Error ? err.message : copy.sendFailed });
      }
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
    if (!openRef.current || isBusy || emailState !== "sent" || otpCode.length !== OTP_CODE_LENGTH)
      return;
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
        const errorKey = getOtpErrorKey(result.error.code);
        if (errorKey) {
          setError({ field: "otp", message: copy[errorKey] });
        } else {
          setError({ message: result.error.message || copy.verificationFailed });
        }
        setEmailState("sent");
        return;
      }
      await handleAuthenticated(attempt);
    } catch (err) {
      if (!isCurrentAuthAttempt(authAttemptRef.current, attempt, controller.signal)) return;
      setError({ message: err instanceof Error ? err.message : copy.verificationFailed });
      setEmailState("sent");
    } finally {
      if (emailAbortRef.current === controller) emailAbortRef.current = null;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100dvh-3rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border-border bg-card/95 p-6 text-card-foreground shadow-[0_34px_110px_rgba(0,0,0,0.72)] sm:max-h-[calc(100dvh-10rem)]"
        hideCloseButton
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-background text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <SignInIcon className="h-4 w-4" />
            </div>
            <DialogTitle className="font-serif text-2xl leading-tight">{copy.title}</DialogTitle>
            <DialogDescription className="mt-2 text-foreground/70 text-sm leading-6">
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

        <div
          className={
            verificationIssue
              ? "mt-6 rounded-lg border border-border bg-background p-3 text-sm leading-5"
              : "sr-only"
          }
        >
          <p role="status">{verificationIssue}</p>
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
        </div>

        {open && turnstileSiteKey ? (
          <div className="mt-3">
            <TurnstileWidget
              ref={turnstileRef}
              key={turnstileResetKey}
              siteKey={turnstileSiteKey}
              action="signup"
              theme="light"
              size="flexible"
              execution="render"
              appearance="interaction-only"
              onToken={handleTurnstileToken}
              onExpire={handleTurnstileExpire}
              onError={handleTurnstileError}
              className="min-h-0 border-0 bg-transparent p-0"
            />
          </div>
        ) : null}

        <button
          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 font-semibold text-primary-foreground text-sm transition hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/45 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-60"
          aria-busy={isGoogleLoading}
          disabled={isBusy || !verificationReady}
          onClick={() => {
            if (openRef.current && !isBusy && turnstileSiteKey && turnstileTokenRef.current) {
              setError(null);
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
            <p
              className="rounded-lg border border-border bg-background p-3 text-foreground text-sm leading-6"
              id={`${id}-sent`}
            >
              {copy.sent}
            </p>
            <label className="font-medium text-foreground text-sm" htmlFor={`${id}-code`}>
              {copy.code}
            </label>
            <input
              aria-describedby={otpInvalid ? `${id}-sent ${id}-error` : `${id}-sent`}
              aria-invalid={otpInvalid}
              autoComplete="one-time-code"
              className="h-11 rounded-lg border border-input bg-background px-3 text-foreground text-sm outline-hidden placeholder:text-foreground/45 focus-visible:ring-2 focus-visible:ring-foreground/35 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              disabled={isBusy}
              id={`${id}-code`}
              inputMode="numeric"
              maxLength={OTP_CODE_LENGTH}
              name="otp"
              onChange={(event) => {
                setOtpCode(normalizeOtpCode(event.currentTarget.value));
                setError((current) => (current?.field === "otp" ? null : current));
              }}
              placeholder={copy.codePlaceholder}
              required
              spellCheck={false}
              type="text"
              value={otpCode}
            />
            <button
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 font-semibold text-foreground text-sm transition hover:bg-muted/55 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/35 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isBusy || otpCode.length !== OTP_CODE_LENGTH}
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
            <label className="font-medium text-foreground text-sm" htmlFor={`${id}-email`}>
              {copy.email}
            </label>
            <input
              aria-describedby={emailInvalid ? `${id}-error` : undefined}
              aria-invalid={emailInvalid}
              autoComplete="username"
              className="h-11 rounded-lg border border-input bg-background px-3 text-foreground text-sm outline-hidden placeholder:text-foreground/45 focus-visible:ring-2 focus-visible:ring-foreground/35 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              disabled={isBusy}
              id={`${id}-email`}
              name="email"
              onChange={(event) => {
                setEmail(event.currentTarget.value);
                setError((current) => (current?.field === "email" ? null : current));
              }}
              onInvalid={(event) => {
                event.preventDefault();
                setError({ field: "email", message: copy.invalidEmail });
                event.currentTarget.focus();
              }}
              placeholder={copy.emailPlaceholder}
              required
              spellCheck={false}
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

        <p
          id={`${id}-error`}
          role="alert"
          className={
            visibleError
              ? "mt-4 flex items-start gap-2 text-destructive text-sm leading-6"
              : "sr-only"
          }
        >
          {visibleError && (
            <WarningCircleIcon aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
          )}
          {visibleError}
        </p>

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
