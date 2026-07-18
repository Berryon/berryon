import { Logo } from "@/components/common/logo";
import { env } from "@/env";
import { getCommunityLink } from "@/lib/community-link";
import { ROUTES } from "@/lib/routes";
import { openSubscriptionDialog } from "@/stores/use-subscription-store";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

const MARKETING_IMAGE_TOOLS_URL = "https://berryon.art/image-tools";
const MARKETING_PRIVACY_URL = "https://berryon.art/privacy";
const MARKETING_TERMS_URL = "https://berryon.art/terms";

export function PublicFooter() {
  const { t, i18n } = useTranslation(["common", "public"]);
  const communityLink = getCommunityLink({
    locale: i18n.resolvedLanguage,
    discordUrl: env.VITE_DISCORD_URL,
  });

  return (
    <footer className="border-t border-white/10 bg-black/25">
      <div className="container mx-auto px-4 py-12 sm:px-6">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <Link to={ROUTES.HOME}>
              <Logo />
            </Link>
            <p className="mt-4 max-w-xs text-sm text-muted-foreground">
              {t("public:footer.description")}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
              {t("public:footer.product")}
            </h3>
            <ul className="mt-4 space-y-2">
              <li>
                <a
                  href={MARKETING_IMAGE_TOOLS_URL}
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t("public:header.imageTools")}
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openSubscriptionDialog()}
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t("public:header.pricing")}
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-6">
            <div>
              <h3 className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                {t("public:footer.community")}
              </h3>
              <ul className="mt-4 space-y-2">
                <li>
                  <a
                    href={communityLink.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {t(communityLink.footerLabelKey)}
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                {t("public:footer.legal")}
              </h3>
              <ul className="mt-4 space-y-2">
                <li>
                  <a
                    href={MARKETING_PRIVACY_URL}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {t("common:legal.privacy")}
                  </a>
                </li>
                <li>
                  <a
                    href={MARKETING_TERMS_URL}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {t("common:legal.terms")}
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 md:flex-row">
          <p className="text-sm text-muted-foreground">
            {t("public:footer.copyright", { year: new Date().getFullYear() })}
          </p>
        </div>
      </div>
    </footer>
  );
}
