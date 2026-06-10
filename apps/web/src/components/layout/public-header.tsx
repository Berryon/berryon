import { LanguageSwitcher } from "@/components/common/language-switcher";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { env } from "@/env";
import { useScroll } from "@/hooks/use-scroll";
import { useSession } from "@/lib/auth-client";
import { getCommunityLink } from "@/lib/community-link";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { openSubscriptionDialog } from "@/stores/use-subscription-store";
import { List } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

const MARKETING_IMAGE_TOOLS_URL = "https://berryon.art/image-tools";

interface PublicHeaderProps {
  transparent?: boolean;
}

export function PublicHeader({ transparent = false }: PublicHeaderProps) {
  const { data: session, isPending } = useSession();
  const scrolled = useScroll(10);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { t, i18n } = useTranslation(["common", "public"]);

  const showSolid = !transparent || scrolled;
  const communityLink = getCommunityLink({
    locale: i18n.resolvedLanguage,
    discordUrl: env.VITE_DISCORD_URL,
  });
  const handleOpenSubscription = () => {
    setMobileMenuOpen(false);
    openSubscriptionDialog();
  };

  return (
    <header
      className={cn(
        "fixed top-0 z-50 w-full transition-all duration-300",
        showSolid
          ? "border-b border-white/10 bg-background/80 backdrop-blur-xl"
          : "bg-transparent backdrop-blur-none",
      )}
    >
      <div className="container mx-auto flex h-16 items-center justify-between px-4 sm:px-6">
        <Link to={ROUTES.HOME}>
          <Logo />
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          <a
            href={MARKETING_IMAGE_TOOLS_URL}
            className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("public:header.imageTools")}
          </a>
          <button
            type="button"
            onClick={handleOpenSubscription}
            className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("public:header.pricing")}
          </button>
          <a
            href={communityLink.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:text-foreground"
          >
            {t(communityLink.headerLabelKey)}
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <LanguageSwitcher />

          <div className="hidden items-center gap-2 md:flex">
            {isPending ? (
              <span className="text-sm text-muted-foreground">{t("common:status.loading")}</span>
            ) : session ? (
              <Button asChild size="sm">
                <Link to={ROUTES.HOME}>{t("common:actions.goToApp")}</Link>
              </Button>
            ) : (
              <Button size="sm" asChild>
                <Link to={ROUTES.LOGIN}>{t("common:actions.signIn")}</Link>
              </Button>
            )}
          </div>

          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild className="md:hidden">
              <Button variant="ghost" size="sm" className="h-10 w-10 rounded-xl px-0">
                <List className="h-5 w-5" />
                <span className="sr-only">{t("public:header.openMenu")}</span>
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="w-[300px] border-white/10 bg-card/95 p-5 sm:w-[360px]"
            >
              <nav className="flex flex-col gap-4 pt-10">
                <a
                  href={MARKETING_IMAGE_TOOLS_URL}
                  className="text-sm font-medium uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t("public:header.imageTools")}
                </a>
                <button
                  type="button"
                  onClick={handleOpenSubscription}
                  className="text-sm font-medium uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t("public:header.pricing")}
                </button>
                <a
                  href={communityLink.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t(communityLink.headerLabelKey)}
                </a>
                <div className="my-4 h-px bg-white/10" />
                <div className="pb-2">
                  <LanguageSwitcher />
                </div>
                {isPending ? (
                  <span className="text-muted-foreground">{t("common:status.loading")}</span>
                ) : session ? (
                  <Button asChild>
                    <Link to={ROUTES.HOME}>{t("common:actions.goToApp")}</Link>
                  </Button>
                ) : (
                  <Button asChild>
                    <Link to={ROUTES.LOGIN}>{t("common:actions.signIn")}</Link>
                  </Button>
                )}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
