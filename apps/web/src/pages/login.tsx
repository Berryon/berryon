import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { authClient, useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useLocation } from "react-router-dom";

export function LoginPage() {
  const { data: session, isPending } = useSession();
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string } })?.from?.pathname || ROUTES.HOME;
  const { t } = useTranslation(["common", "auth"]);

  // Already logged in — redirect to home (or where they came from)
  if (!isPending && session) {
    return <Navigate to={from} replace />;
  }

  const [isLoading, setIsLoading] = useState<"google" | "github" | null>(null);
  const [error, setError] = useState("");

  const handleSocialLogin = async (provider: "google" | "github") => {
    setError("");
    setIsLoading(provider);

    try {
      await authClient.signIn.social({
        provider,
        callbackURL: `${window.location.origin}${from}`,
      });
    } catch (err) {
      setError(t("common:errors.unexpected"));
      setIsLoading(null);
    }
  };

  return (
    <div className="container mx-auto flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-16 sm:px-6">
      <Card className="w-full max-w-md border-white/10 bg-card/70 backdrop-blur-xl">
        <CardHeader className="space-y-1 text-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Berryon Access
          </p>
          <CardTitle className="text-2xl font-bold">{t("auth:login.title")}</CardTitle>
          <CardDescription>{t("auth:login.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
          )}

          <Button
            variant="outline"
            className="w-full border-white/10 bg-white/[0.02] hover:bg-white/[0.06]"
            onClick={() => handleSocialLogin("google")}
            disabled={isLoading !== null}
          >
            {isLoading === "google" ? (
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
                {t("auth:login.continueWithGoogle")}
              </>
            )}
          </Button>

          <Button
            variant="outline"
            className="w-full border-white/10 bg-white/[0.02] hover:bg-white/[0.06]"
            onClick={() => handleSocialLogin("github")}
            disabled={isLoading !== null}
          >
            {isLoading === "github" ? (
              t("common:status.connecting")
            ) : (
              <>
                <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"
                  />
                </svg>
                {t("auth:login.continueWithGitHub")}
              </>
            )}
          </Button>

          <p className="text-center text-xs text-muted-foreground">{t("auth:login.agreement")}</p>
          <p className="text-center text-xs text-muted-foreground">
            <Link to={ROUTES.REGISTER} className="underline decoration-white/25 underline-offset-4">
              {t("common:actions.getStarted")}
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
