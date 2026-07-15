import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("app layout shell avoids backdrop blur classes", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const filesToCheck = [
    resolve(appRoot, "components/layout/app-header.tsx"),
    resolve(appRoot, "components/layout/app-sidebar.tsx"),
    resolve(appRoot, "components/ui/dropdown-menu.tsx"),
  ];

  for (const file of filesToCheck) {
    const source = readFileSync(file, "utf8");
    assert.equal(
      /backdrop-blur(?:-[a-z0-9]+)?/.test(source),
      false,
      `backdrop blur class found in ${file}`,
    );
  }
});

test("app sidebar exposes community entry inside the main workspace", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");
  const communitySource = readFileSync(
    resolve(appRoot, "components/layout/sidebar-community-link.tsx"),
    "utf8",
  );

  assert.match(sidebarSource, /SidebarCommunityLink/);
  assert.match(communitySource, /getCommunityLink/);
  assert.match(communitySource, /sidebar\.community/);
  assert.match(communitySource, /DiscordIcon/);
  assert.match(communitySource, /FeishuIcon/);
  assert.match(sidebarSource, /<FeedbackDialog[\s\S]*<SidebarCommunityLink \/>/);
  assert.match(sidebarSource, /<FeedbackDialog[\s\S]*<SidebarCommunityLink collapsed \/>/);
});

test("app sidebar links assets to the full asset library page", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");

  assert.match(sidebarSource, /title: t\("sidebar\.assets"\)/);
  assert.match(sidebarSource, /href: ROUTES\.ASSETS/);
  assert.doesNotMatch(sidebarSource, /isAssetLibraryOpen/);
});

test("app sidebar exposes moodboards as a standalone workspace entry", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");

  assert.match(sidebarSource, /title: t\("sidebar\.moodboards"\)/);
  assert.match(sidebarSource, /href: ROUTES\.MOODBOARDS/);
});

test("app sidebar links to explore inside the main workspace", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");

  assert.match(sidebarSource, /title: t\("sidebar\.explore"\)/);
  assert.match(sidebarSource, /href: ROUTES\.EXPLORE/);
});

test("app sidebar links product updates to the marketing apex", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");

  assert.match(sidebarSource, /MARKETING_CHANGELOG_URL = "https:\/\/berryon\.art\/changelog"/);
  assert.match(sidebarSource, /href: MARKETING_CHANGELOG_URL/);
  assert.match(sidebarSource, /external: true/);
  assert.equal(sidebarSource.match(/target="_blank"/g)?.length, 2);
  assert.equal(sidebarSource.match(/rel="noopener noreferrer"/g)?.length, 2);
  assert.doesNotMatch(sidebarSource, /useChangelogUnread/);
  assert.doesNotMatch(sidebarSource, /showNew/);
  assert.doesNotMatch(sidebarSource, />\s*NEW\s*</);
});

test("app sidebar keeps credits status separate from purchase actions", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");

  assert.match(sidebarSource, /openRechargeDialog/);
  assert.match(sidebarSource, /openSubscriptionDialog/);
  assert.match(sidebarSource, /sidebar\.buyCredits/);
  assert.match(sidebarSource, /sidebar\.upgradeToPro/);
  assert.match(sidebarSource, /sidebar\.creditsStatus/);
  assert.match(sidebarSource, /sidebar\.currentAvailable/);
  assert.match(sidebarSource, /sidebar\.periodAllowance/);
  assert.match(sidebarSource, /const planActionLabel = t\("sidebar\.upgradeToPro"\);/);
  assert.match(sidebarSource, /creditsAmountLabel/);
  assert.match(sidebarSource, /subscriptionBalance \/ subscriptionMonthlyCredits/);
  assert.match(sidebarSource, /hasActivePlan && subscriptionMonthlyCredits > 0/);
  assert.match(sidebarSource, /onClick=\{handleOpenBilling\}[\s\S]*sidebar\.creditsStatus/);
  assert.match(sidebarSource, /onClick=\{handleOpenRecharge\}/);
  assert.match(sidebarSource, /onClick=\{handleOpenSubscription\}/);
  assert.doesNotMatch(sidebarSource, /handlePlanAction/);
  assert.doesNotMatch(sidebarSource, /sidebar\.managePlan/);
  assert.doesNotMatch(sidebarSource, /planActionHint/);
  assert.doesNotMatch(sidebarSource, /className="group w-full rounded-2xl/);
});

function collectTsFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      return collectTsFiles(fullPath);
    }
    return entry.isFile() && /\.(ts|tsx)$/.test(entry.name) ? [fullPath] : [];
  });
}

test("app-level asset library stays independent from tldraw runtime", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const filesToCheck = [
    resolve(appRoot, "layouts/app-frame.tsx"),
    resolve(appRoot, "layouts/app-layout.tsx"),
    ...collectTsFiles(resolve(appRoot, "components/assets")),
  ];

  for (const file of filesToCheck) {
    const source = readFileSync(file, "utf8");
    assert.equal(source.includes('from "tldraw"'), false, `tldraw import found in ${file}`);
    assert.equal(source.includes("from 'tldraw'"), false, `tldraw import found in ${file}`);
  }
});

test("app frame does not mount the manage asset dialog", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const source = readFileSync(resolve(appRoot, "layouts/app-frame.tsx"), "utf8");

  assert.doesNotMatch(source, /ManageAssetDialog/);
  assert.doesNotMatch(source, /isManageAssetDialogOpen/);
  assert.doesNotMatch(source, /<AssetDialog mode="manage" \/>/);
});

test("asset dialog does not clear open state when the lazy dialog mounts", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const source = readFileSync(resolve(appRoot, "components/assets/asset-dialog.tsx"), "utf8");

  assert.doesNotMatch(
    source,
    /useEffect\(\(\) => \{\s*useAssetStore\.getState\(\)\.closeDialog\(\);\s*\}, \[\]\);/,
  );
});

test("asset dialog defers route-unmount close so StrictMode remount can cancel it", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const source = readFileSync(resolve(appRoot, "components/assets/asset-dialog.tsx"), "utf8");

  assert.match(source, /const unmountCloseRef = useRef<ReturnType<typeof setTimeout>>\(\);/);
  assert.match(source, /clearTimeout\(unmountCloseRef\.current\);/);
  assert.match(source, /unmountCloseRef\.current = setTimeout\(\(\) => \{/);
  assert.match(source, /state\.closeDialog\(\);/);
  assert.match(source, /\}, 0\);/);
});
