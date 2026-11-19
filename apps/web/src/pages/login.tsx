import { EnvelopeSimple } from "@phosphor-icons/react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation, useNavigate } from "react-router";
import { getOtpErrorKey, isOtpCodeComplete, normalizeOtpCode } from "@/components/auth/otp-code";
import { OtpCodeInput } from "@/components/auth/otp-code-input";
import { TurnstileWidget, type TurnstileWidgetHandle } from "@/components/auth/turnstile-widget";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { env } from "@/env";
import { ApiError, quietApi } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";
import { getLoginRedirectTarget } from "./login-redirect";

export function LoginPage() {
  const { data: session, isPending } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const from = getLoginRedirectTarget(
    (location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null)
      ?.from,
  );
  const { t } = useTranslation(["common", "auth"]);
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [isLoadingGoogle, setIsLoadingGoogle] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState<{ message: string; field?: "email" | "otp" } | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const turnstileRef = useRef<TurnstileWidgetHandle | null>(null);

  const isTurnstileRequired = Boolean(env.VITE_TURNSTILE_SITE_KEY);

  const handleTurnstileToken = useCallback(() => {}, []);

  const handleTurnstileExpire = useCallback(() => {}, []);

  const resetTurnstile = useCallback(() => {
    turnstileRef.current?.reset();
    setTurnstileResetKey((key) => key + 1);
  }, []);

  const handleTurnstileError = useCallback(() => {
    setError({ message: t("common:errors.unexpected") });
  }, [t]);

  const isLoading = isLoadingGoogle || isSendingOtp || isVerifyingOtp;
  const emailInvalid = error?.field === "email";
  const otpInvalid = error?.field === "otp";
  const errorRegion = (
    <div
      id="login-error"
      role="alert"
      className={error ? "rounded-md bg-destructive/10 p-3 text-sm text-destructive" : "sr-only"}
    >
      {error?.message}
    </div>
  );

  const getCaptchaToken = useCallback(async () => {
    if (!isTurnstileRequired) return "";

    const token = await turnstileRef.current?.execute();
    if (!token) {
      throw new Error("Turnstile verification failed");
    }

    return token;
  }, [isTurnstileRequired]);

  const prepareSignupReward = useCallback(
    async (signupEmail?: string) => {
      const turnstileToken = await getCaptchaToken();
      const response = await quietApi.api["signup-rewards"].prepare.$post({
        json: {
          ...(signupEmail ? { email: signupEmail } : {}),
          ...(turnstileToken ? { turnstileToken } : {}),
        },
      });
      if (!response.ok) {
        throw new Error("Signup reward verification failed");
      }

      // Siteverify tokens are single-use. Reset for a later login attempt or resend.
      turnstileRef.current?.reset();
    },
    [getCaptchaToken],
  );

  // Already logged in — redirect
  if (!isPending && session) {
    return <Navigate to={from} replace />;
  }

  const handleGoogleLogin = async () => {
    setError(null);
    setIsLoadingGoogle(true);

    try {
      await prepareSignupReward();
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: `${window.location.origin}${from}`,
      });
      if (result.error) {
        throw new Error(result.error.message || t("common:errors.unexpected"));
      }
    } catch {
      setError({ message: t("common:errors.unexpected") });
      resetTurnstile();
      setIsLoadingGoogle(false);
    }
  };

  const sendOtp = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) return;

    setError(null);
    setIsSendingOtp(true);
    try {
      await prepareSignupReward(trimmedEmail);
      const result = await authClient.emailOtp.sendVerificationOtp({
        email: trimmedEmail,
        type: "sign-in",
      });
      if (result.error) {
        if (result.error.code === "INVALID_EMAIL" && !otpSent) {
          setError({ field: "email", message: t("auth:invalidEmail") });
        } else {
          setError({ message: result.error.message || t("common:errors.unexpected") });
        }
        resetTurnstile();
        setIsSendingOtp(false);
      } else {
        turnstileRef.current?.reset();
        setOtpSent(true);
        setOtpCode("");
        setIsSendingOtp(false);
      }
    } catch (authError) {
      if (authError instanceof ApiError && authError.code === "EMAIL_DOMAIN_NOT_ALLOWED") {
        setError({ field: "email", message: t("auth:unsupportedEmailDomain") });
      } else {
        setError({ message: t("common:errors.unexpected") });
      }
      resetTurnstile();
      setIsSendingOtp(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendOtp();
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeOtpCode(otpCode);
    if (!isOtpCodeComplete(code)) return;

    setError(null);
    setIsVerifyingOtp(true);

    try {
      const result = await authClient.signIn.emailOtp({
        email: email.trim(),
        otp: code,
      });

      if (result.error) {
        const errorKey = getOtpErrorKey(result.error.code);
        if (errorKey) {
          setError({ field: "otp", message: t(`auth:emailOtp.${errorKey}`) });
        } else {
          setError({ message: result.error.message || t("common:errors.unexpected") });
        }
        setIsVerifyingOtp(false);
        return;
      }

      navigate(from, { replace: true });
    } catch {
      setError({ message: t("common:errors.unexpected") });
      setIsVerifyingOtp(false);
    }
  };

  // Verification state — OTP sent
  if (otpSent) {
    return (
      <div className="container mx-auto flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-16 sm:px-6">
        <Card className="w-full max-w-md border-white/10 bg-card/70 backdrop-blur-xl">
          <CardHeader className="space-y-1 text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <EnvelopeSimple size={24} weight="duotone" />
            </div>
            <CardTitle className="text-2xl font-bold">{t("auth:emailOtp.checkEmail")}</CardTitle>
            <CardDescription>{t("auth:emailOtp.sentTo", { email })}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {errorRegion}
            {isTurnstileRequired && (
              <TurnstileWidget
                ref={turnstileRef}
                key={turnstileResetKey}
                siteKey={env.VITE_TURNSTILE_SITE_KEY}
                action="signup"
                execution="execute"
                appearance="interaction-only"
                onToken={handleTurnstileToken}
                onExpire={handleTurnstileExpire}
                onError={handleTurnstileError}
                className="min-h-0 border-0 bg-transparent p-0"
              />
            )}
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <label htmlFor="login-otp" className="block text-center font-medium text-sm">
                {t("auth:emailOtp.codePlaceholder")}
              </label>
              <OtpCodeInput
                aria-describedby={otpInvalid ? "login-otp-expiry login-error" : "login-otp-expiry"}
                aria-invalid={otpInvalid}
                id="login-otp"
                value={otpCode}
                onChange={(value) => {
                  setOtpCode(value);
                  setError((current) => (current?.field === "otp" ? null : current));
                }}
                disabled={isLoading}
                autoFocus
              />
              <Button
                type="submit"
                className="w-full"
                disabled={isLoading || !isOtpCodeComplete(otpCode)}
              >
                {isVerifyingOtp ? t("common:status.loading") : t("auth:emailOtp.verifyCode")}
              </Button>
            </form>
            <p id="login-otp-expiry" className="text-center text-xs text-muted-foreground">
              {t("auth:emailOtp.expiresIn")}
            </p>
            <Button variant="outline" className="w-full" disabled={isLoading} onClick={sendOtp}>
              {isSendingOtp ? t("common:status.sending") : t("auth:emailOtp.resendCode")}
            </Button>
            <Button
              variant="ghost"
              className="w-full"
              disabled={isLoading}
              onClick={() => {
                setOtpSent(false);
                setEmail("");
                setOtpCode("");
                setError(null);
                resetTurnstile();
              }}
            >
              {t("auth:emailOtp.useDifferentEmail")}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-16 sm:px-6">
      <Card className="w-full max-w-md border-white/10 bg-card/70 backdrop-blur-xl">
        <CardHeader className="space-y-1 text-center">
          <Logo textOnly className="text-xs text-muted-foreground" />
          <CardTitle className="text-2xl font-bold">{t("auth:title")}</CardTitle>
          <CardDescription>{t("auth:description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {errorRegion}

          {isTurnstileRequired && (
            <TurnstileWidget
              ref={turnstileRef}
              key={turnstileResetKey}
              siteKey={env.VITE_TURNSTILE_SITE_KEY}
              action="signup"
              execution="execute"
              appearance="execute"
              onToken={handleTurnstileToken}
              onExpire={handleTurnstileExpire}
              onError={handleTurnstileError}
              className="min-h-0 border-0 bg-transparent p-0"
            />
          )}

          {/* Email OTP form */}
          <form onSubmit={handleSendOtp} className="space-y-3">
            <label htmlFor="login-email" className="block font-medium text-sm">
              {t("auth:email")}
            </label>
            <Input
              aria-describedby={emailInvalid ? "login-error" : undefined}
              aria-invalid={emailInvalid}
              autoComplete="username"
              id="login-email"
              name="email"
              type="email"
              spellCheck={false}
              value={email}
              onChange={(event) => {
                setEmail(event.currentTarget.value);
                setError((current) => (current?.field === "email" ? null : current));
              }}
              onInvalid={(event) => {
                event.preventDefault();
                setError({ field: "email", message: t("auth:invalidEmail") });
                event.currentTarget.focus();
              }}
              disabled={isLoading}
              required
              className="bg-background"
            />
            <Button type="submit" className="w-full" disabled={isLoading || !email.trim()}>
              {isSendingOtp ? t("common:status.sending") : t("auth:sendCode")}
            </Button>
          </form>

          {/* Divider */}
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-card px-2 text-muted-foreground">{t("auth:orContinueWith")}</span>
            </div>
          </div>

          {/* Google OAuth */}
          <Button
            variant="outline"
            className="w-full border-white/10 bg-white/2 hover:bg-white/6"
            onClick={handleGoogleLogin}
            disabled={isLoading}
          >
            {isLoadingGoogle ? (
              t("common:status.connecting")
            ) : (
              <>
                <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>{t("auth:continueWithGoogle")}</span>
              </>
            )}
          </Button>

          <p className="text-center text-xs text-muted-foreground">{t("auth:agreement")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
