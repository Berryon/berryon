import { useEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation, useNavigate } from "react-router";
import { sendLoginOtp, trackLoginTiming } from "@/components/auth/email-otp-send";
import { LoginLayout } from "@/components/auth/login-layout";
import { LoginProviders } from "@/components/auth/login-providers";
import { getOtpErrorKey, isOtpCodeComplete, normalizeOtpCode } from "@/components/auth/otp-code";
import { OtpCodeInput } from "@/components/auth/otp-code-input";
import {
  TURNSTILE_SCRIPT_SRC,
  TurnstileWidget,
  type TurnstileWidgetHandle,
} from "@/components/auth/turnstile-widget";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { env } from "@/env";
import { authClient, useSession } from "@/lib/auth-client";
import { parseOAuthErrorCode } from "@/lib/oauth-error";
import { getLoginRedirectTarget } from "./login-redirect";

export function LoginPage() {
  const { data: session, isPending } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const from = getLoginRedirectTarget(
    (location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null)
      ?.from,
    location.search,
  );
  const { t } = useTranslation(["common", "auth"]);
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [pendingProvider, setPendingProvider] = useState<"google" | "discord" | null>(null);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState<{ message: string; field?: "email" | "otp" } | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle | null>(null);
  const socialPending = useRef(false);
  const otpPending = useRef(false);
  const localLogin = env.VITE_SELF_HOST_MODE && env.VITE_LOCAL_EMAIL_LOGIN;
  const autoLogin = env.VITE_SELF_HOST_MODE && env.VITE_LOCAL_AUTO_LOGIN;
  const [autoLoginPending, setAutoLoginPending] = useState(autoLogin);
  const autoLoginStarted = useRef(false);
  const siteKey = env.VITE_TURNSTILE_SITE_KEY.trim();

  const isLoading = pendingProvider !== null || isSendingOtp || isVerifyingOtp;
  const emailInvalid = error?.field === "email";
  const otpInvalid = error?.field === "otp";
  const errorRegion = (
    <div
      id="login-error"
      role="alert"
      className={
        error ? "rounded-md mb-4 bg-destructive/10 p-3 text-sm text-destructive" : "sr-only"
      }
    >
      {error?.message}
    </div>
  );

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search ?? "");
    const rawError = searchParams.get("error");
    const errorKind = parseOAuthErrorCode(rawError);
    if (!errorKind) return;

    if (errorKind === "discord_email_unverified") {
      setError({ message: t("auth:discordEmailUnverified") });
    } else if (errorKind === "email_domain_not_allowed") {
      setError({ message: t("auth:unsupportedEmailDomain") });
    } else if (errorKind === "account_not_linked") {
      setError({ message: t("auth:accountNotLinked") });
    } else if (errorKind === "generic") {
      setError({ message: t("common:errors.unexpected") });
    } else {
      setError(null);
    }

    searchParams.delete("error");
    searchParams.delete("error_description");
    const nextSearch = searchParams.toString();
    navigate(
      {
        pathname: location.pathname ?? "/login",
        search: nextSearch ? `?${nextSearch}` : "",
        hash: location.hash ?? "",
      },
      { replace: true, state: location.state },
    );
  }, [location.hash, location.pathname, location.search, location.state, navigate, t]);

  useEffect(() => {
    if (!autoLogin || isPending || session || autoLoginStarted.current) return;
    autoLoginStarted.current = true;
    void authClient
      .$fetch("/sign-in/local-workspace", { method: "POST", body: {} })
      .then((result) => {
        if (result.error) throw result.error;
        window.location.replace(from);
      })
      .catch(() => setAutoLoginPending(false));
  }, [autoLogin, from, isPending, session]);

  if (siteKey) preload(TURNSTILE_SCRIPT_SRC, { as: "script" });

  // Already logged in — redirect
  if (!isPending && session) {
    return <Navigate to={from} replace />;
  }

  if (autoLoginPending) {
    return (
      <LoginLayout
        title={t("auth:localWorkspace.title")}
        description={t("auth:localWorkspace.body")}
      >
        <div className="flex justify-center py-6">
          <BerryonLoader size="inline" />
        </div>
      </LoginLayout>
    );
  }

  const handleSocialLogin = async (provider: "google" | "discord") => {
    if (socialPending.current) return;
    socialPending.current = true;
    setError(null);
    setPendingProvider(provider);

    try {
      const start = performance.now();
      const result = await authClient.signIn.social({
        provider,
        disableRedirect: true,
        callbackURL: `${window.location.origin}${from}`,
        errorCallbackURL: `${window.location.origin}/login?returnTo=${encodeURIComponent(from)}`,
      });
      if (result.error || !result.data?.url) {
        throw new Error(result.error?.message || t("common:errors.unexpected"));
      }
      trackLoginTiming(`${provider}_navigation`, "login", start, provider);
      window.location.assign(result.data.url);
    } catch {
      setError({ message: t("common:errors.unexpected") });
      socialPending.current = false;
      setPendingProvider(null);
    }
  };

  const sendOtp = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || otpPending.current || socialPending.current) return;
    otpPending.current = true;

    setError(null);
    setIsSendingOtp(true);
    try {
      const { error } = await sendLoginOtp(turnstileRef.current, trimmedEmail, "login");
      if (!error) {
        setOtpSent(true);
        setOtpCode("");
      } else if (error.code === "EMAIL_DOMAIN_NOT_ALLOWED") {
        setError({ field: "email", message: t("auth:unsupportedEmailDomain") });
      } else if (error.code === "INVALID_EMAIL" && !otpSent) {
        setError({ field: "email", message: t("auth:invalidEmail") });
      } else if (error.code === "TURNSTILE_UNAVAILABLE") {
        setError({ message: t("auth:emailOtp.verificationUnavailable") });
      } else if (error.code?.startsWith("TURNSTILE_")) {
        setError({ message: t("auth:emailOtp.securityCheckFailed") });
      } else {
        setError({ message: error.message || t("common:errors.unexpected") });
      }
    } catch {
      setError({ message: t("common:errors.unexpected") });
    } finally {
      otpPending.current = false;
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

  return (
    <LoginLayout
      title={
        otpSent
          ? t(localLogin ? "auth:emailOtp.localCode" : "auth:emailOtp.checkEmail")
          : t("auth:title")
      }
      description={
        localLogin
          ? t("auth:emailOtp.localHint")
          : otpSent
            ? t("auth:emailOtp.sentTo", { email })
            : t("auth:description")
      }
    >
      {errorRegion}
      {siteKey && (
        <TurnstileWidget
          ref={turnstileRef}
          siteKey={siteKey}
          action="email_otp_send"
          execution="execute"
          appearance="interaction-only"
          className="min-h-0 border-0 bg-transparent p-0"
        />
      )}
      {otpSent ? (
        <div className="space-y-4">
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
            }}
          >
            {t("auth:emailOtp.useDifferentEmail")}
          </Button>
        </div>
      ) : (
        <>
          {!localLogin && (
            <>
              <LoginProviders
                discordLabel={
                  pendingProvider === "discord"
                    ? t("common:status.connecting")
                    : t("auth:continueWithDiscord")
                }
                discordBusy={pendingProvider === "discord"}
                disabled={pendingProvider !== null}
                onDiscord={() => handleSocialLogin("discord")}
              >
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => handleSocialLogin("google")}
                  disabled={pendingProvider !== null}
                >
                  {pendingProvider === "google" ? (
                    t("common:status.connecting")
                  ) : (
                    <>
                      <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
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
              </LoginProviders>
              <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex-1 border-t border-border" />
                {t("auth:separator")}
                <span className="flex-1 border-t border-border" />
              </div>
            </>
          )}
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
              placeholder={t("auth:emailPlaceholder")}
            />
            <Button
              variant="outline"
              size="lg"
              type="submit"
              className="w-full"
              disabled={isLoading || !email.trim()}
            >
              {isSendingOtp ? t("common:status.sending") : t("auth:sendCode")}
            </Button>
          </form>
        </>
      )}
    </LoginLayout>
  );
}
