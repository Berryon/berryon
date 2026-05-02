import { LanguageSwitcher } from "@/components/common/language-switcher";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { useTranslation } from "react-i18next";
import { Link, Outlet } from "react-router-dom";

/**
 * Lightweight chrome for low-frequency content pages.
 * Keeps pricing and changelog out of the marketing header/footer model without
 * adding app navigation to pages that can still be visited while signed out.
 */
export function ContentLayout() {
  const { data: session, isPending } = useSession();
  const { t } = useTranslation("common");

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/60 bg-background">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            to={session ? ROUTES.HOME : ROUTES.LANDING}
            className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Logo />
          </Link>

          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            {isPending ? (
              <span className="hidden text-sm text-muted-foreground sm:inline">
                {t("status.loading")}
              </span>
            ) : session ? (
              <Button asChild size="sm">
                <Link to={ROUTES.HOME}>{t("actions.goToApp")}</Link>
              </Button>
            ) : (
              <Button asChild size="sm">
                <Link to={ROUTES.LOGIN}>{t("actions.signIn")}</Link>
              </Button>
            )}
          </div>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  );
}
