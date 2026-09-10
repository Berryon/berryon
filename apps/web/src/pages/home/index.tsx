import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { Logo } from "@/components/common/logo";
import { Gpt25LaunchBar } from "@/components/layout/gpt25-launch-bar";
import { Button } from "@/components/ui/button";
import { AppFrame } from "@/layouts/app-frame";
import { useSession } from "@/lib/auth-client";
import { getDocumentLanguage } from "@/lib/public-locale";
import { ROUTES } from "@/lib/routes";
import { ExploreFeedSection } from "./explore-feed-section";
import { HomePageContent } from "./home-page-content";

function SignedOutHomeFrame({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation(["projects", "common"]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-50 border-b border-border/70 bg-background/95">
        <Gpt25LaunchBar locale={getDocumentLanguage("/app", i18n.resolvedLanguage ?? "en")} />
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-6">
          <Link to={ROUTES.HOME} aria-label={t("projects:home.public.logoLabel")}>
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Button variant="ghost" size="sm" asChild>
              <Link to={ROUTES.LOGIN}>{t("common:actions.signIn")}</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/register">{t("common:actions.getStarted")}</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>{children}</main>
    </div>
  );
}

export function HomePage() {
  const { data: session, isPending } = useSession();
  const { t } = useTranslation("common");

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-muted-foreground">{t("status.loading")}</div>
      </div>
    );
  }

  if (session) {
    return (
      <AppFrame>
        <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-6">
          <HomePageContent isAuthenticated={Boolean(session)} />
          <ExploreFeedSection />
        </div>
      </AppFrame>
    );
  }

  return (
    <SignedOutHomeFrame>
      <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-6">
        <HomePageContent isAuthenticated={Boolean(session)} />
        <ExploreFeedSection />
      </div>
    </SignedOutHomeFrame>
  );
}
