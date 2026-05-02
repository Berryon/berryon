import { TurnstileWidget } from "@/components/auth/turnstile-widget";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { env } from "@/env";
import { api } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";
import { getCommunityLink } from "@/lib/community-link";
import { ROUTES } from "@/lib/routes";
import { EnvelopeSimple, Ticket } from "@phosphor-icons/react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation } from "react-router-dom";

export function LoginPage() {
  const { data: session, isPending } = useSession();
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string } })?.from?.pathname || ROUTES.HOME;
  const { t, i18n } = useTranslation(["common", "auth"]);
  const [email, setEmail] = useState("");
  const [isLoadingGoogle, setIsLoadingGoogle] = useState(false);
  const [isLoadingMagicLink, setIsLoadingMagicLink] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [error, setError] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  // Invite code state (beta mode)
  const [inviteCode, setInviteCode] = useState("");
  const [inviteCodeVerified, setInviteCodeVerified] = useState(false);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);

  const isBetaMode = env.VITE_BETA_MODE;
  const isTurnstileRequired = Boolean(env.VITE_TURNSTILE_SITE_KEY);
  const communityLink = getCommunityLink({
    locale: i18n.resolvedLanguage,
    discordUrl: env.VITE_DISCORD_URL,
  });

  const handleTurnstileToken = useCallback((token: string) => {
    setTurnstileToken(token);
  }, []);

  const handleTurnstileExpire = useCallback(() => {
    setTurnstileToken("");
  }, []);

  const resetTurnstile = useCallback(() => {
    setTurnstileToken("");
    setTurnstileResetKey((key) => key + 1);
  }, []);

  const handleTurnstileError = useCallback(() => {
    resetTurnstile();
    setError(t("common:errors.unexpected"));
  }, [resetTurnstile, t]);

  const isLoading = isLoadingGoogle || isLoadingMagicLink;
  const isTurnstileBlocked = isTurnstileRequired && !turnstileToken;

  // Already logged in — redirect
  if (!isPending && session) {
    return <Navigate to={from} replace />;
  }

  const handleVerifyInviteCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;

    setError("");
    setIsVerifyingCode(true);
    try {
      const response = await api.api["invite-codes"].validate.$post({
        json: { code: inviteCode.trim() },
      });
      const json = await response.json();
      if (json.success) {
        setInviteCodeVerified(true);
      } else {
        const reason = (json as { error?: { message?: string } }).error?.message || "invalid_code";
        let inviteCodeError = t("auth:inviteCode.invalid");
        if (reason === "expired") {
          inviteCodeError = t("auth:inviteCode.expired");
        }
        if (reason === "fully_used") {
          inviteCodeError = t("auth:inviteCode.fullyUsed");
        }
        setError(inviteCodeError);
      }
    } catch {
      setError(t("auth:inviteCode.invalid"));
    } finally {
      setIsVerifyingCode(false);
    }
  };

  const prepareSignupReward = async (nextEmail?: string) => {
    const json: { email?: string; turnstileToken?: string } = {};

    if (nextEmail) {
      json.email = nextEmail;
    }

    if (turnstileToken) {
      json.turnstileToken = turnstileToken;
    }

    const response = await api.api["signup-rewards"].prepare.$post({ json });
    const body = await response.json();

    if (!response.ok || !body.success) {
      throw new Error("Failed to prepare signup reward");
    }
  };

  const handleGoogleLogin = async () => {
    if (isTurnstileBlocked) return;

    setError("");
    setIsLoadingGoogle(true);

    try {
      await prepareSignupReward();

      await authClient.signIn.social({
        provider: "google",
        callbackURL: `${window.location.origin}${from}`,
      });
    } catch {
      setError(t("common:errors.unexpected"));
      resetTurnstile();
      setIsLoadingGoogle(false);
    }
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    if (isTurnstileBlocked) return;

    setError("");
    setIsLoadingMagicLink(true);
    try {
      // Claim invite code before starting auth flow
      if (isBetaMode && inviteCode.trim()) {
        await api.api["invite-codes"].claim.$post({
          json: { code: inviteCode.trim(), email: email.trim() },
        });
      }

      await prepareSignupReward(email.trim());

      const result = await authClient.signIn.magicLink({
        email: email.trim(),
        callbackURL: `${window.location.origin}${from}`,
      });
      if (result.error) {
        setError(result.error.message || t("common:errors.unexpected"));
        resetTurnstile();
        setIsLoadingMagicLink(false);
      } else {
        setMagicLinkSent(true);
        setIsLoadingMagicLink(false);
      }
    } catch {
      setError(t("common:errors.unexpected"));
      resetTurnstile();
      setIsLoadingMagicLink(false);
    }
  };

  // Success state — magic link sent
  if (magicLinkSent) {
    return (
      <div className="container mx-auto flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-16 sm:px-6">
        <Card className="w-full max-w-md border-white/10 bg-card/70 backdrop-blur-xl">
          <CardHeader className="space-y-1 text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <EnvelopeSimple size={24} weight="duotone" />
            </div>
            <CardTitle className="text-2xl font-bold">{t("auth:magicLink.checkEmail")}</CardTitle>
            <CardDescription>{t("auth:magicLink.sentTo", { email })}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-center text-xs text-muted-foreground">
              {t("auth:magicLink.expiresIn")}
            </p>
            <Button
              variant="ghost"
              className="w-full"
              onClick={() => {
                setMagicLinkSent(false);
                setEmail("");
              }}
            >
              {t("auth:magicLink.useDifferentEmail")}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Beta mode: invite code gate step
  if (isBetaMode && !inviteCodeVerified) {
    return (
      <div className="container mx-auto flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-16 sm:px-6">
        <Card className="w-full max-w-md border-white/10 bg-card/70 backdrop-blur-xl">
          <CardHeader className="space-y-1 text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <Ticket size={24} weight="duotone" />
            </div>
            <CardTitle className="text-2xl font-bold">{t("auth:inviteCode.title")}</CardTitle>
            <CardDescription>{t("auth:inviteCode.description")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && (
              <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </div>
            )}

            <form onSubmit={handleVerifyInviteCode} className="space-y-3">
              <Input
                type="text"
                placeholder={t("auth:inviteCode.placeholder")}
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                disabled={isVerifyingCode}
                required
                className="bg-background text-center font-mono text-lg tracking-widest"
                maxLength={10}
              />
              <Button
                type="submit"
                className="w-full"
                disabled={isVerifyingCode || !inviteCode.trim()}
              >
                {isVerifyingCode ? t("auth:inviteCode.verifying") : t("auth:inviteCode.submit")}
              </Button>
            </form>

            <p className="text-center text-xs text-muted-foreground">
              <a
                href={communityLink.href}
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-foreground"
              >
                {t("auth:inviteCode.getCode")}
              </a>
            </p>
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
          {error && (
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
          )}

          {isTurnstileRequired && (
            <TurnstileWidget
              key={turnstileResetKey}
              siteKey={env.VITE_TURNSTILE_SITE_KEY}
              onToken={handleTurnstileToken}
              onExpire={handleTurnstileExpire}
              onError={handleTurnstileError}
            />
          )}

          {/* Magic link email form */}
          <form onSubmit={handleMagicLink} className="space-y-3">
            <Input
              type="email"
              placeholder={t("auth:emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isLoading}
              required
              className="bg-background"
            />
            <Button
              type="submit"
              className="w-full"
              disabled={isLoading || isTurnstileBlocked || !email.trim()}
            >
              {isLoadingMagicLink ? t("common:status.sending") : t("auth:sendMagicLink")}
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
            className="w-full border-white/10 bg-white/[0.02] hover:bg-white/[0.06]"
            onClick={handleGoogleLogin}
            disabled={isLoading || isTurnstileBlocked}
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
                {t("auth:continueWithGoogle")}
              </>
            )}
          </Button>

          <p className="text-center text-xs text-muted-foreground">{t("auth:agreement")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
