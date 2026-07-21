import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { app as enApp } from "../../locales/en/app";
import { app as zhCnApp } from "../../locales/zh-CN/app";

test("app sidebar shows the beta badge next to the Berryon logo in expanded mode", () => {
  const source = readFileSync(resolve(import.meta.dirname, "app-sidebar.tsx"), "utf8");

  assert.match(source, /import \{ BetaBadge \} from "@\/components\/common\/beta-badge"/);
  assert.match(source, /<Logo size="lg" \/>/);
  assert.match(source, /<BetaBadge label=\{t\("sidebar\.betaLabel"\)\} className="shrink-0" \/>/);
  assert.equal(enApp.sidebar.betaLabel, "Beta");
  assert.equal(zhCnApp.sidebar.betaLabel, "Beta");
});

test("app sidebar commerce labels have matching English and Chinese locale keys", () => {
  const requiredKeys = [
    "commerceCenter",
    "openCommerceCenter",
    "currentPlanLabel",
    "availableCreditsLabel",
    "planValue",
    "inviteReward",
    "more",
    "mobileMenuTitle",
    "mobileMenuDescription",
  ];
  const missingKeys: string[] = [];
  for (const key of requiredKeys) {
    if (!Object.prototype.hasOwnProperty.call(enApp.sidebar, key)) {
      missingKeys.push(`en.app.sidebar.${key}`);
    }
    if (!Object.prototype.hasOwnProperty.call(zhCnApp.sidebar, key)) {
      missingKeys.push(`zh-CN.app.sidebar.${key}`);
    }
  }

  assert.deepEqual(missingKeys, []);
});

test("app sidebar places Brand Kits directly after Projects", () => {
  const source = readFileSync(resolve(import.meta.dirname, "app-sidebar.tsx"), "utf8");

  assert.match(source, /sidebar\.projects[\s\S]*sidebar\.brandKits[\s\S]*sidebar\.explore/);
  assert.equal(enApp.sidebar.brandKits, "Brand Kits");
  assert.equal(zhCnApp.sidebar.brandKits, "品牌套件");
});

test("app sidebar gates primary admin navigation between workspace and external items", () => {
  const source = readFileSync(resolve(import.meta.dirname, "app-sidebar.tsx"), "utf8");
  const navItemsStart = source.indexOf("const navItems: SidebarNavItem[]");
  const navItemsEnd = source.indexOf("\n\n  return (", navItemsStart);

  assert.ok(navItemsStart >= 0, "AppSidebar must define its primary navigation items");
  assert.ok(navItemsEnd > navItemsStart, "AppSidebar primary navigation must be inspectable");

  const navItemsSource = source.slice(navItemsStart, navItemsEnd);
  assert.match(
    navItemsSource,
    /adminData\?\.isAdmin[\s\S]*title: t\("header\.admin"\)[\s\S]*href: ROUTES\.ADMIN[\s\S]*icon: ShieldCheck/,
    "AppSidebar must gate the direct Admin item with the existing admin check",
  );

  const moodboardsIndex = navItemsSource.indexOf('title: t("sidebar.moodboards")');
  const adminIndex = navItemsSource.indexOf("href: ROUTES.ADMIN");
  const featureGuideIndex = navItemsSource.indexOf('title: t("sidebar.featureGuide")');
  const changelogIndex = navItemsSource.indexOf('title: t("sidebar.changelog")');

  assert.ok(
    moodboardsIndex < adminIndex &&
      adminIndex < featureGuideIndex &&
      featureGuideIndex < changelogIndex,
    "Admin must follow internal workspace items and precede external navigation",
  );
});
