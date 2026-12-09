import { ArrowUpRight, CaretDown, GithubLogo } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { PublicAccountMenu } from "@/components/layout/public-account-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AppLanguage } from "@/i18n/config";
import { readLocalePreference } from "@/lib/locale-preference";
import {
  getExplicitPublicLocale,
  getLocalizedPublicPath,
  getPublicLocale,
  getPublicRouteLocales,
} from "@/lib/public-locale";
import { ROUTES } from "@/lib/routes";
import { MarketingLanguageSelect } from "../../../marketing/components/marketing/MarketingLanguageSelect";
import { commonCopy } from "../../../marketing/data/locales/common";
import {
  getMainNavigation,
  type MainNavigationItem as NavigationItem,
} from "../../../marketing/data/navigation";
import {
  getLocalizedPath,
  localeLabels,
  type MarketingLocale,
  resolveLocaleFromLanguageTags,
  stripLocaleFromPath,
} from "../../../marketing/lib/i18n";
import { siteUrl } from "../../../marketing/lib/routes";
import { ReleaseLaunchBar } from "./release-launch-bar";

const IS_SELF_HOST = import.meta.env?.VITE_SELF_HOST_MODE === "true";
const GITHUB_REPO_URL = "https://github.com/Berryon/berryon";

const ossNavigationLabels: Record<
  "en" | "zh-CN",
  { home: string; comparePricing: string; enterprise: string; github: string }
> = {
  en: {
    home: "Home",
    comparePricing: "Compare Pricing",
    enterprise: "Enterprise",
    github: "GitHub",
  },
  "zh-CN": { home: "首页", comparePricing: "价格对比", enterprise: "企业版", github: "GitHub" },
};

function getOssNavigation(locale: MarketingLocale): readonly NavigationItem[] {
  const labels = ossNavigationLabels[locale === "zh-CN" ? "zh-CN" : "en"];
  return [
    { label: labels.home, href: "/app" },
    { label: labels.comparePricing, href: siteUrl("/compare-pricing") },
    { label: labels.enterprise, href: siteUrl("/enterprise") },
    { label: labels.github, href: GITHUB_REPO_URL },
  ];
}

function NavigationEntry({
  item,
  locale,
  currentPath,
  mobile,
}: {
  item: NavigationItem;
  locale: MarketingLocale;
  currentPath: string;
  mobile: boolean;
}) {
  const menuGroups = item.groups ?? (item.links ? [{ title: "", links: item.links }] : []);
  // Compare localized paths and treat nested pages as part of their section, so
  // /tools/image-tools keeps the Tools entry active.
  function isCurrentPath(href?: string, localize?: boolean) {
    if (!href) return false;
    const target = localize === false ? href : getLocalizedPublicPath(href, locale);
    return currentPath === target || (target !== "/" && currentPath.startsWith(`${target}/`));
  }
  const active =
    isCurrentPath(item.href) ||
    menuGroups.some((group) => group.links.some((link) => isCurrentPath(link.href, link.localize)));
  const threeColumns = menuGroups.length > 2;
  let dropdownWidth = item.groups ? "w-[min(34rem,calc(100vw-2rem))]" : "w-64";
  let gridColumns = item.groups ? "grid gap-1 sm:grid-cols-2" : "";
  if (threeColumns) {
    dropdownWidth = "w-[min(52rem,calc(100vw-2rem))]";
    gridColumns = "grid gap-1 sm:grid-cols-3";
  }
  const classes = `relative inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 font-normal tracking-normal transition-colors after:pointer-events-none after:absolute after:inset-x-3 after:bottom-0 after:h-px after:content-[''] after:origin-center after:bg-marketing-accent after:transition-transform after:duration-200 hover:bg-foreground/4 hover:text-foreground hover:after:scale-x-100 ${mobile ? "text-[13px]" : "text-[14px]"} ${active ? "text-foreground after:scale-x-100" : "text-muted-foreground after:scale-x-0"}`;
  if (!menuGroups.length && item.href?.startsWith("https://")) {
    return (
      <a
        className={classes}
        data-testid="marketing-nav-link"
        href={item.href}
        rel="noopener noreferrer"
        target="_blank"
      >
        {item.label}
      </a>
    );
  }
  if (!menuGroups.length) {
    return (
      <Link
        className={classes}
        data-testid="marketing-nav-link"
        to={getLocalizedPath(item.href ?? ROUTES.PRICING, locale)}
      >
        {item.label}
      </Link>
    );
  }
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button className={classes} data-testid="marketing-nav-link" type="button">
          {item.label}
          <CaretDown aria-hidden="true" className="h-3 w-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={mobile ? "start" : "center"}
        sideOffset={8}
        className={`${dropdownWidth} max-h-[min(34rem,75vh)] overflow-y-auto rounded-2xl border-foreground/6 bg-popover p-1.5 shadow-[0_16px_40px_rgba(26,26,26,0.12)]`}
      >
        <div className={gridColumns}>
          {menuGroups.map((group) => (
            <div className="min-w-0 p-1" key={group.title || item.label}>
              {group.title ? (
                <p className="px-3 pt-2 pb-1 font-medium text-[11px] text-muted-foreground/70 uppercase tracking-[0.12em]">
                  {group.title}
                </p>
              ) : null}
              {group.links.map((link) => {
                const linkActive = isCurrentPath(link.href, link.localize);
                return (
                  <DropdownMenuItem
                    asChild
                    key={link.href}
                    className={`relative rounded-xl px-3 py-2.5 text-[14px] ${linkActive ? "text-marketing-accent-strong" : "text-muted-foreground"} focus:bg-foreground/4 focus:text-foreground ${link.badge ? "pr-12" : ""}`}
                  >
                    <Link
                      data-active={linkActive ? "true" : undefined}
                      data-testid="marketing-nav-menu-link"
                      to={
                        link.localize === false
                          ? link.href
                          : getLocalizedPublicPath(link.href, locale)
                      }
                    >
                      {link.label}
                      {link.badge ? (
                        <Badge
                          variant="secondary"
                          className="pointer-events-none absolute top-1 right-2 px-1.5 py-0 text-[10px] leading-4"
                        >
                          {link.badge}
                        </Badge>
                      ) : null}
                    </Link>
                  </DropdownMenuItem>
                );
              })}
            </div>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PublicHeader({
  locale,
  showLanguageSwitcher = true,
}: {
  language?: AppLanguage;
  locale?: MarketingLocale;
  showLanguageSwitcher?: boolean;
}) {
  const location = useLocation();
  const { pathname } = location;
  const activeLocale = locale ?? getPublicLocale(pathname);
  const copy = commonCopy[activeLocale];
  const currentPath = stripLocaleFromPath(pathname);
  const navigation: readonly NavigationItem[] = IS_SELF_HOST
    ? getOssNavigation(activeLocale)
    : getMainNavigation(activeLocale);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (currentPath === "/tools") setMounted(true);
  }, [currentPath]);
  const languageOptions = getPublicRouteLocales(currentPath).map((optionLocale) => ({
    href: `${getLocalizedPath(currentPath, optionLocale)}${mounted && currentPath === "/tools" ? location.search : ""}`,
    label: localeLabels[optionLocale],
    locale: optionLocale,
  }));
  useEffect(() => {
    if (getExplicitPublicLocale(pathname)) return;

    let preferredLocale = readLocalePreference();
    preferredLocale ??= resolveLocaleFromLanguageTags(
      navigator.languages?.length ? navigator.languages : [navigator.language],
    );
    if (!preferredLocale || preferredLocale === "en") return;

    const target = getLocalizedPublicPath(pathname, preferredLocale);
    if (target === pathname) return;
    window.location.replace(`${target}${location.search}${location.hash}`);
  }, [location.hash, location.search, pathname]);

  return (
    <header className="marketing-header sticky top-0 z-30 border-b border-foreground/6 bg-background/90 backdrop-blur-md">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-foreground focus:outline-2"
      >
        {copy.nav.skipToContent}
      </a>
      {IS_SELF_HOST ? null : <ReleaseLaunchBar locale={activeLocale} />}
      <nav className="mx-auto flex h-[60px] w-full max-w-352 items-center justify-between gap-2 px-4 md:px-6">
        <Link
          className="flex shrink-0 items-center gap-2 rounded-full pr-1 hover:opacity-80"
          to={getLocalizedPath("/", activeLocale)}
          aria-label={copy.nav.homeLabel}
        >
          <img
            className="h-7 w-7 object-contain"
            src="/assets/logo.webp"
            alt=""
            width={28}
            height={28}
          />
          <span className="hidden min-[420px]:inline font-medium text-[15px] tracking-[-0.01em] text-foreground">
            Berryon
          </span>
        </Link>
        <div className="hidden items-center gap-0.5 lg:flex" data-marketing-nav-root>
          {navigation.map((item) => (
            <NavigationEntry
              key={`${currentPath}:${item.label}`}
              item={item}
              locale={activeLocale}
              currentPath={currentPath}
              mobile={false}
            />
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <PublicAccountMenu
            locale={activeLocale}
            languageSelect={
              showLanguageSwitcher && languageOptions.length > 1 ? (
                <MarketingLanguageSelect
                  label={copy.nav.switchLanguageLabel}
                  locale={activeLocale}
                  options={languageOptions}
                />
              ) : null
            }
          />
          <a
            className="hidden h-9 items-center gap-1.5 rounded-full border border-foreground/12 px-3.5 text-[13px] font-medium text-foreground/80 transition-colors hover:border-foreground/25 hover:bg-foreground/4 hover:text-foreground sm:inline-flex"
            data-testid="header-github"
            href={GITHUB_REPO_URL}
            rel="noopener noreferrer"
            target="_blank"
          >
            <GithubLogo aria-hidden className="size-4" weight="fill" />
            GitHub
          </a>
          <Button asChild className="group rounded-full px-3 sm:px-4">
            <Link to={ROUTES.HOME} data-testid="header-open-app">
              {copy.nav.openCanvas}
              <ArrowUpRight
                aria-hidden
                className="hidden sm:block motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
              />
            </Link>
          </Button>
        </div>
      </nav>
      <nav
        aria-label={copy.nav.mobileLabel}
        className="relative flex flex-wrap gap-1 border-t border-foreground/6 px-3 py-2 lg:hidden"
        data-marketing-nav-root
      >
        {navigation.map((item) => (
          <NavigationEntry
            key={`${currentPath}:${item.label}`}
            item={item}
            locale={activeLocale}
            currentPath={currentPath}
            mobile
          />
        ))}
      </nav>
    </header>
  );
}
