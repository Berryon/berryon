import { Link, useLocation } from "react-router";
import type { AppLanguage } from "@/i18n/config";
import { getLocalizedPublicPath, getPublicLocale } from "@/lib/public-locale";
import { getFooterNavigation } from "../../../marketing/data";
import { commonCopy } from "../../../marketing/data/locales/common";
import { getLocalizedPath, type MarketingLocale } from "../../../marketing/lib/i18n";

export function PublicFooter({
  locale,
}: {
  language?: AppLanguage;
  locale?: MarketingLocale;
} = {}) {
  const pathname = useLocation().pathname;
  const activeLocale = locale ?? getPublicLocale(pathname);
  const copy = commonCopy[activeLocale];
  const navigation = getFooterNavigation(activeLocale);
  return (
    <footer
      className="bg-[#141414] px-4 py-16 text-[#f4f3f1] md:px-6 md:py-20"
      data-testid="marketing-footer"
    >
      <div className="mx-auto w-full max-w-352">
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
          className="mt-14 grid gap-8 sm:grid-cols-2 lg:grid-cols-5"
        >
          {navigation.map((group) => (
            <section key={group.title}>
              <h2 className="font-medium text-[13px] text-[#f4f3f1]/55">{group.title}</h2>
              <ul className="mt-4 grid gap-2.5">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      className="text-[14px] leading-6 text-[#f4f3f1]/70 hover:text-white"
                      data-testid="marketing-footer-link"
                      to={getLocalizedPublicPath(link.href, activeLocale)}
                      rel={link.href.startsWith("mailto:") ? "nofollow" : undefined}
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <div className="mt-14 flex flex-col gap-2 border-t border-[#f4f3f1]/10 pt-6 text-xs leading-6 text-[#f4f3f1]/45 sm:flex-row sm:items-center sm:justify-between">
          <p>{copy.footer.rights}</p>
          <p>{copy.footer.note}</p>
        </div>
      </div>
    </footer>
  );
}
