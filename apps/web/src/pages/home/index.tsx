import { LanguageSwitcher } from "@/components/common/language-switcher";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { AppFrame } from "@/layouts/app-frame";
import { useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ExploreFeedSection } from "./explore-feed-section";
import { HomePageContent } from "./home-page-content";

function PublicHomePage() {
  const { t } = useTranslation(["projects", "common"]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/70 bg-background/95">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-6">
          <Link to={ROUTES.LANDING} aria-label={t("projects:home.public.logoLabel")}>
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

      <main>
        <section className="mx-auto w-full max-w-6xl px-5 pb-6 pt-12 sm:px-6 sm:pt-16">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              {t("projects:home.public.eyebrow")}
            </p>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">
              {t("projects:home.public.title")}
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
              {t("projects:home.public.description")}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button asChild>
                <Link to="/register">{t("projects:home.public.primaryCta")}</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to={ROUTES.LOGIN}>{t("projects:home.public.secondaryCta")}</Link>
              </Button>
            </div>
          </div>
        </section>

        <div className="mx-auto w-full max-w-6xl px-5 pb-12 sm:px-6">
          <ExploreFeedSection className="mt-6" />
        </div>
      </main>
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
          <HomePageContent />
          <ExploreFeedSection />
        </div>
      </AppFrame>
    );
  }

  return <PublicHomePage />;
}
