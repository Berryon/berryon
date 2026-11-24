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

test("app sidebar create buttons open the project chooser", () => {
  const source = readFileSync(resolve(import.meta.dirname, "app-sidebar.tsx"), "utf8");
  const openMatches = source.match(/setCreateOpen\(true\)/g) ?? [];

  assert.equal(openMatches.length, 2);
  assert.match(
    source,
    /<CreateProjectDialog open=\{createOpen\} onOpenChange=\{setCreateOpen\} \/>/,
  );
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
