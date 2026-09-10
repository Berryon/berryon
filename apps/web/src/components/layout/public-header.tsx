import { ArrowUpRight, CaretDown } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { PublicAccountMenu } from "@/components/layout/public-account-menu";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AppLanguage } from "@/i18n/config";
import {
  getExplicitPublicLocale,
  getLocalizedPublicPath,
  getPublicLocale,
  getPublicRouteLocales,
} from "@/lib/public-locale";
import { ROUTES } from "@/lib/routes";
import { MarketingLanguageSelect } from "../../../marketing/components/marketing/MarketingLanguageSelect";
import { getMainNavigation } from "../../../marketing/data";
import { commonCopy } from "../../../marketing/data/locales/common";
import {
  getLocalizedPath,
  isMarketingLocale,
  LOCALE_PREFERENCE_COOKIE_NAME,
  LOCALE_PREFERENCE_STORAGE_KEY,
  localeLabels,
  type MarketingLocale,
  resolveLocaleFromLanguageTags,
  stripLocaleFromPath,
} from "../../../marketing/lib/i18n";
import { Gpt25LaunchBar } from "./gpt25-launch-bar";

type NavigationItem = {
  label: string;
  href?: string;
  links?: readonly { href: string; label: string; localize?: boolean }[];
  groups?: readonly {
    title: string;
    links: readonly { href: string; label: string; localize?: boolean }[];
  }[];
};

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
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancelClose = () => clearTimeout(closeTimer.current);
  const closeSoon = () => {
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  };
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const menuGroups = item.groups ?? (item.links ? [{ title: "", links: item.links }] : []);
  const active =
    item.href === currentPath ||
    menuGroups.some((group) => group.links.some((link) => link.href === currentPath));
  const classes = `inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 font-normal tracking-normal transition-colors hover:bg-foreground/4 hover:text-foreground ${mobile ? "text-[13px]" : "text-[14px]"} ${active ? "text-foreground" : "text-muted-foreground"}`;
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
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          className={classes}
          data-testid="marketing-nav-link"
          type="button"
          onPointerEnter={(event) => {
            cancelClose();
            if (!mobile && event.pointerType === "mouse") setOpen(true);
          }}
          onPointerLeave={closeSoon}
        >
          {item.label}
          <CaretDown aria-hidden="true" className="h-3 w-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={mobile ? "start" : "center"}
        sideOffset={8}
        className={`${item.groups ? "w-[min(34rem,calc(100vw-2rem))]" : "w-64"} max-h-[min(34rem,75vh)] overflow-y-auto rounded-2xl border-foreground/6 bg-popover p-1.5 shadow-[0_16px_40px_rgba(26,26,26,0.12)]`}
        onPointerEnter={cancelClose}
        onPointerLeave={closeSoon}
      >
        <div className={item.groups ? "grid gap-1 sm:grid-cols-2" : ""}>
          {menuGroups.map((group) => (
            <div className="min-w-0 p-1" key={group.title || item.label}>
              {group.title ? (
                <p className="px-3 pt-2 pb-1 font-medium text-[11px] text-muted-foreground/70 uppercase tracking-[0.12em]">
                  {group.title}
                </p>
              ) : null}
              {group.links.map((link) => (
                <DropdownMenuItem
                  asChild
                  key={link.href}
                  className="rounded-xl px-3 py-2.5 text-[14px] text-muted-foreground focus:bg-foreground/4 focus:text-foreground"
                >
                  <Link
                    data-testid="marketing-nav-menu-link"
                    to={
                      link.localize === false
                        ? link.href
                        : getLocalizedPublicPath(link.href, locale)
                    }
                  >
                    {link.label}
                  </Link>
                </DropdownMenuItem>
              ))}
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
  const navigation: readonly NavigationItem[] = getMainNavigation(activeLocale);
  const languageOptions = getPublicRouteLocales(currentPath).map((optionLocale) => ({
    href: getLocalizedPath(currentPath, optionLocale),
    label: localeLabels[optionLocale],
    locale: optionLocale,
  }));
  useEffect(() => {
    if (getExplicitPublicLocale(pathname)) return;

    let preferredLocale: MarketingLocale | undefined;
    try {
      const storedLocale = window.localStorage.getItem(LOCALE_PREFERENCE_STORAGE_KEY);
      if (storedLocale && isMarketingLocale(storedLocale)) preferredLocale = storedLocale;
    } catch {
      // Browser language remains available when storage is blocked.
    }
    const cookieLocale = document.cookie
      .split("; ")
      .find((cookie) => cookie.startsWith(`${LOCALE_PREFERENCE_COOKIE_NAME}=`))
      ?.split("=")[1];
    if (!preferredLocale && cookieLocale) {
      try {
        const decodedLocale = decodeURIComponent(cookieLocale);
        if (isMarketingLocale(decodedLocale)) preferredLocale = decodedLocale;
      } catch {
        // Ignore malformed preference cookies.
      }
    }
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
      <Gpt25LaunchBar locale={activeLocale} />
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
                  cookieName={LOCALE_PREFERENCE_COOKIE_NAME}
                  label={copy.nav.switchLanguageLabel}
                  locale={activeLocale}
                  options={languageOptions}
                  storageKey={LOCALE_PREFERENCE_STORAGE_KEY}
                />
              ) : null
            }
          />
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
