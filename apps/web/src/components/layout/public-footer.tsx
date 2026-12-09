import { Link, useLocation } from "react-router";
import type { AppLanguage } from "@/i18n/config";
import { getLocalizedPublicPath, getPublicLocale } from "@/lib/public-locale";
import { commonCopy } from "../../../marketing/data/locales/common";
import { getFooterNavigation } from "../../../marketing/data/navigation";
import { getLocalizedPath, type MarketingLocale } from "../../../marketing/lib/i18n";
import { siteUrl } from "../../../marketing/lib/routes";

const IS_SELF_HOST = import.meta.env?.VITE_SELF_HOST_MODE === "true";
const GITHUB_REPO_URL = "https://github.com/Berryon/berryon";

const ossFooterLabels = {
  en: {
    title: "Berryon OSS",
    studio: "Open Studio",
    comparePricing: "Compare Pricing",
    enterprise: "Enterprise",
    github: "GitHub",
    license: "AGPL-3.0 License",
  },
  "zh-CN": {
    title: "Berryon 开源版",
    studio: "打开工作台",
    comparePricing: "价格对比",
    enterprise: "企业版",
    github: "GitHub",
    license: "AGPL-3.0 许可证",
  },
} as const;

const footerLinkClassName =
  "rounded-sm text-[13px] leading-6 text-foreground/75 decoration-foreground/35 underline-offset-4 hover:text-foreground hover:underline hover:decoration-marketing-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

function getOssFooterNavigation(locale: MarketingLocale) {
  const labels = ossFooterLabels[locale === "zh-CN" ? "zh-CN" : "en"];
  return [
    {
      title: labels.title,
      links: [
        { label: labels.studio, href: "/app" },
        { label: labels.comparePricing, href: siteUrl("/compare-pricing") },
        { label: labels.enterprise, href: siteUrl("/enterprise") },
        { label: labels.github, href: GITHUB_REPO_URL },
        { label: labels.license, href: `${GITHUB_REPO_URL}/blob/main/LICENSE` },
      ],
    },
  ];
}

export function PublicFooter({
  locale,
}: {
  language?: AppLanguage;
  locale?: MarketingLocale;
} = {}) {
  const pathname = useLocation().pathname;
  const activeLocale = locale ?? getPublicLocale(pathname);
  const copy = commonCopy[activeLocale];
  const navigation = IS_SELF_HOST
    ? getOssFooterNavigation(activeLocale)
    : getFooterNavigation(activeLocale);
  return (
    <footer
      className="marketing-footer px-4 py-16 text-foreground md:px-6 md:py-20"
      data-testid="marketing-footer"
    >
      <div className="relative z-10 mx-auto w-full max-w-352">
        <Link
          className="inline-flex items-center gap-2 rounded-full hover:opacity-80"
          to={getLocalizedPath("/", activeLocale)}
          aria-label={copy.footer.homeLabel}
        >
          <img
            className="h-7 w-7 object-contain"
            src="/assets/logo.webp"
            alt=""
            width={28}
            height={28}
            loading="lazy"
          />
          <span className="font-medium text-[15px] tracking-[-0.01em]">Berryon</span>
        </Link>
        <p className="mt-8 max-w-xl font-serif text-3xl italic leading-tight md:text-4xl">
          {copy.footer.tagline}
        </p>
        <nav
          aria-label={copy.footer.navigationLabel}
          className="marketing-footer-nav mt-12 grid grid-cols-2 gap-x-6 gap-y-9"
        >
          {navigation.map((group) => (
            <section
              key={group.title}
              className={group.links.length > 8 ? "marketing-footer-tools" : undefined}
            >
              <h2 className="font-semibold text-[13px] text-foreground">{group.title}</h2>
              <ul className="mt-4 grid gap-2.5">
                {group.links.map((link) => (
                  <li key={link.href}>
                    {link.href.startsWith("https://") ? (
                      <a
                        className={footerLinkClassName}
                        data-testid="marketing-footer-link"
                        href={link.href}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        className={footerLinkClassName}
                        data-testid="marketing-footer-link"
                        to={getLocalizedPublicPath(link.href, activeLocale)}
                        rel={link.href.startsWith("mailto:") ? "nofollow" : undefined}
                      >
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <div className="mt-14 flex flex-col gap-2 border-t border-foreground/15 pt-6 text-xs leading-6 text-foreground/65 sm:flex-row sm:items-center sm:justify-between">
          <p>{copy.footer.rights}</p>
          <p>{copy.footer.note}</p>
        </div>
      </div>
    </footer>
  );
}
