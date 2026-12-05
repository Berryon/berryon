import { lazy, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { Logo } from "@/components/common/logo";
import { ReleaseLaunchBar } from "@/components/layout/release-launch-bar";
import { ContentSuspense } from "@/components/routing/content-suspense";
import { Button } from "@/components/ui/button";
import { AppFrame } from "@/layouts/app-frame";
import { useSession } from "@/lib/auth-client";
import { getDocumentLanguage } from "@/lib/public-locale";
import { ROUTES } from "@/lib/routes";

const HomePageContent = lazy(() =>
  import("./home-page-content").then((m) => ({ default: m.HomePageContent })),
);

function SignedOutHomeFrame({
  children,
  showAuthActions,
}: {
  children: ReactNode;
  showAuthActions: boolean;
}) {
  const location = useLocation();
  const { t, i18n } = useTranslation("common");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-50 border-b border-border/70 bg-background/95">
        <ReleaseLaunchBar locale={getDocumentLanguage("/app", i18n.resolvedLanguage ?? "en")} />
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-6">
          <Link to={ROUTES.HOME} aria-label={t("actions.backToHome")}>
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            {showAuthActions ? (
              <>
                <Button variant="ghost" size="sm" asChild>
                  <Link to={ROUTES.LOGIN} state={{ from: location }}>
                    {t("common:actions.signIn")}
                  </Link>
                </Button>
                <Button size="sm" asChild>
                  <Link to={ROUTES.LOGIN} state={{ from: location }}>
                    {t("common:actions.getStarted")}
                  </Link>
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </header>

      <main>{children}</main>
    </div>
  );
}

export function HomePage() {
  const { data: session, isPending } = useSession();

  const content = (
    <div className="mx-auto w-full max-w-6xl px-5 py-4 sm:px-6">
      <ContentSuspense>
        <HomePageContent isAuthenticated={Boolean(session)} isSessionPending={isPending} />
      </ContentSuspense>
    </div>
  );

  if (session) return <AppFrame>{content}</AppFrame>;
  return <SignedOutHomeFrame showAuthActions={!isPending}>{content}</SignedOutHomeFrame>;
}
