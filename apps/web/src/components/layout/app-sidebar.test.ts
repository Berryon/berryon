import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { ShieldCheck } from "@phosphor-icons/react";
import { ROUTES } from "../../lib/routes";
import { app as enApp } from "../../locales/en/app";
import { app as zhCnApp } from "../../locales/zh-CN/app";
import { buildAdminSidebarNavItems } from "./sidebar-admin-navigation";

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
    if (!Object.hasOwn(enApp.sidebar, key)) {
      missingKeys.push(`en.app.sidebar.${key}`);
    }
    if (!Object.hasOwn(zhCnApp.sidebar, key)) {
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

test("app sidebar create buttons link directly to a new canvas", () => {
  const source = readFileSync(resolve(import.meta.dirname, "app-sidebar.tsx"), "utf8");
  const canvasNewLinks = source.match(/to=\{ROUTES\.CANVAS_NEW\}/g) ?? [];

  assert.equal(canvasNewLinks.length, 2);
  assert.doesNotMatch(source, /CreateProjectDialog|ROUTES\.FLOW_NEW/);
});

test("app sidebar derives admin navigation from the user profile without an admin check request", () => {
  const source = readFileSync(resolve(import.meta.dirname, "app-sidebar.tsx"), "utf8");

  assert.match(source, /const \{ data: userData \} = useUserMe\(\)/);
  assert.match(source, /buildAdminSidebarNavItems\(\{ isAdmin: userData\?\.isAdmin/);
  assert.doesNotMatch(source, /admin\.check/);
});

test("admin sidebar navigation is empty for non-admins and exact for admins", () => {
  assert.deepEqual(buildAdminSidebarNavItems({ isAdmin: false, title: "Admin" }), []);
  assert.deepEqual(buildAdminSidebarNavItems({ isAdmin: undefined, title: "Admin" }), []);
  assert.deepEqual(buildAdminSidebarNavItems({ isAdmin: true, title: "Admin" }), [
    {
      title: "Admin",
      href: ROUTES.ADMIN,
      icon: ShieldCheck,
    },
  ]);
});

test("app sidebar hides the Cloud feature guide link and points changelog to GitHub Releases in self-host mode", () => {
  const source = readFileSync(resolve(import.meta.dirname, "app-sidebar.tsx"), "utf8");

  assert.match(source, /selfHostMode = env\.VITE_SELF_HOST_MODE/);
  assert.match(
    source,
    /\.\.\.\(!selfHostMode\s*\?\s*\[\s*\{[\s\S]*sidebar\.featureGuide[\s\S]*getFeatureGuideUrl\("sidebar"\)/,
  );
  assert.match(
    source,
    /SELF_HOST_CHANGELOG_URL = "https:\/\/github\.com\/Berryon\/berryon\/releases"/,
  );
  assert.match(source, /href: selfHostMode \? SELF_HOST_CHANGELOG_URL : MARKETING_CHANGELOG_URL/);
});
