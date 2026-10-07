import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { matchRoutes } from "react-router";
import { appRoutes } from "./lib/app-route-config";

const appSource = readFileSync(resolve(import.meta.dirname, "./App.tsx"), "utf8");
const rootSource = readFileSync(resolve(import.meta.dirname, "./root.tsx"), "utf8");

function assertRouteElement(path: string, id: string, element: RegExp) {
  assert.equal(matchRoutes(appRoutes(), path)?.at(-1)?.route.id, id);
  assert.match(appSource, element);
}

test("App renders the shared route definitions and typed element registry", () => {
  assert.match(appSource, /const routes = appRoutes\(areDevLabsEnabled\);/);
  assert.match(appSource, /satisfies Record<AppRouteId, ReactNode>/);
  assert.match(
    appSource,
    /<Route key=\{route\.id\} path=\{route\.path\} element=\{elements\[route\.id\]\}>/,
  );
  assert.match(appSource, /route\.children \? renderRoutes\(route\.children, elements\)/);
  assert.match(appSource, /renderRoutes\(routes, routeElements\)/);
  assert.match(appSource, /const modalRoutes = routes\.filter\(\(route\) => route\.modal\);/);
  assert.match(appSource, /renderRoutes\(modalRoutes, modalRouteElements\)/);
  assert.match(appSource, /<Routes location=\{backgroundLocation \?\? location\}>/);
  assert.match(
    appSource,
    /exploreDetail: loadingPage\(<ExploreDetailRoute presentation="page" \/>\)/,
  );
  assert.match(
    appSource,
    /<Suspense fallback=\{null\}>\s*<ExploreDetailRoute presentation="modal" \/>/,
  );
});

test("one global toaster mounts before app and public routes, including checkout redirects", () => {
  const rootSource = readFileSync(resolve(import.meta.dirname, "./root.tsx"), "utf8");
  assert.ok(rootSource.indexOf("<Toaster") > -1);
  assert.ok(rootSource.indexOf("<Toaster") < rootSource.indexOf("<Outlet"));
  assert.doesNotMatch(appSource, /<Toaster/);
  assert.match(appSource, /<CheckoutReturnHandler/);
});

test("app shell lazy-loads payment dialogs only when opened", () => {
  assert.match(appSource, /import \{ useRechargeStore \} from "\.\/stores\/use-recharge-store";/);
  assert.match(
    appSource,
    /import \{ useSubscriptionStore \} from "\.\/stores\/use-subscription-store";/,
  );
  assert.match(
    appSource,
    /const RechargeDialog = lazy\(\(\) =>[\s\S]*import\("\.\/components\/common\/recharge-dialog"\)/,
  );
  assert.match(
    appSource,
    /const SubscriptionDialog = lazy\(\(\) =>[\s\S]*import\("\.\/components\/common\/subscription-dialog"\)/,
  );
  assert.match(appSource, /function GlobalPaymentDialogs\(\)/);
  assert.match(appSource, /if \(!isRechargeOpen && !isSubscriptionOpen\) return null;/);
  assert.match(appSource, /isRechargeOpen \? <RechargeDialog \/> : null/);
  assert.match(appSource, /isSubscriptionOpen \? <SubscriptionDialog \/> : null/);
  assert.match(appSource, /<GlobalPaymentDialogs \/>/);
  assert.doesNotMatch(
    appSource,
    /import \{ RechargeDialog \} from "\.\/components\/common\/recharge-dialog";/,
  );
  assert.doesNotMatch(
    appSource,
    /import \{ SubscriptionDialog \} from "\.\/components\/common\/subscription-dialog";/,
  );
});

test("Google One Tap mounts once in the shared root for public and SPA routes", () => {
  assert.match(
    rootSource,
    /import \{ GoogleOneTapPrompt \} from "\.\/components\/auth\/google-one-tap-prompt";/,
  );
  assert.match(
    rootSource,
    /export default function Root\(\)[\s\S]*<GoogleOneTapPrompt \/>[\s\S]*<Outlet \/>/,
  );
  assert.equal(rootSource.match(/<GoogleOneTapPrompt \/>/g)?.length, 1);
  assert.doesNotMatch(appSource, /GoogleOneTapPrompt/);
});

test("public pricing stays outside the SPA router", () => {
  assert.match(appSource, /import \{ ContentLayout \} from "\.\/layouts\/content-layout";/);
  assert.equal(matchRoutes(appRoutes(), "/pricing")?.at(-1)?.route.id, "notFound");
  assert.doesNotMatch(appSource, /path=\{ROUTES\.PRICING\}/);
  assert.doesNotMatch(appSource, /path=\{ROUTES\.CHANGELOG\}/);
  assert.doesNotMatch(appSource, /path=\{ROUTES\.IMAGE_TOOLS\}/);
  assert.doesNotMatch(appSource, /path=\{ROUTES\.PRIVACY\}/);
  assert.doesNotMatch(appSource, /path=\{ROUTES\.TERMS\}/);
});

test("remaining app and content pages are lazy-loaded", () => {
  assert.match(
    appSource,
    /const HomePage = lazy\(\(\) =>[\s\S]*import\("\.\/pages\/home\/index"\)/,
  );
  assert.match(
    appSource,
    /const ProjectsPage = lazy\(\(\) =>[\s\S]*import\("\.\/pages\/dashboard\/projects"\)/,
  );
  assert.match(appSource, /const AdminPage = lazy\(\(\) =>[\s\S]*import\("\.\/pages\/admin"\)/);
  assert.match(
    appSource,
    /const CanvasNewPage = lazy\(\(\) =>[\s\S]*import\("\.\/pages\/canvas\/new"\)/,
  );
  assert.match(
    appSource,
    /const ExplorePage = lazy\(\(\) =>[\s\S]*import\("\.\/pages\/explore\/index"\)/,
  );
  assert.doesNotMatch(appSource, /import \{ AdminPage \} from "\.\/pages\/admin";/);
  assert.doesNotMatch(
    appSource,
    /import \{ ProjectsPage \} from "\.\/pages\/dashboard\/projects";/,
  );
  assert.doesNotMatch(appSource, /import \{ HomePage \} from "\.\/pages\/home\/index";/);
  assert.doesNotMatch(appSource, /import\("\.\/pages\/image-tools"\)/);
  assert.doesNotMatch(appSource, /import\("\.\/pages\/legal"\)/);
  assert.doesNotMatch(appSource, /import \{ PrivacyPage, TermsPage \} from "\.\/pages\/legal";/);
  assert.doesNotMatch(appSource, /import\("\.\/pages\/pricing"\)/);
  assert.doesNotMatch(appSource, /import \{ PricingPage \} from "\.\/pages\/pricing";/);
});

test("legacy SPA landing route redirects to the marketing apex", () => {
  assert.doesNotMatch(appSource, /const LandingPage = lazy/);
  assert.doesNotMatch(appSource, /import\("\.\/pages\/landing-page"\)/);
  assert.match(appSource, /const MARKETING_HOME_URL = "https:\/\/berryon\.art\/";/);
  assertRouteElement(
    "/landing",
    "landing",
    /landing: <ExternalRedirect to=\{MARKETING_HOME_URL\} \/>/,
  );
  assertRouteElement(
    "/welcome",
    "welcome",
    /welcome: <ExternalRedirect to=\{MARKETING_HOME_URL\} \/>/,
  );
});

test("legacy SPA changelog route redirects to the marketing changelog", () => {
  assert.doesNotMatch(appSource, /const ChangelogPage = lazy/);
  assert.doesNotMatch(appSource, /import\("\.\/pages\/changelog\/index"\)/);
  assert.match(appSource, /const MARKETING_CHANGELOG_URL = "https:\/\/berryon\.art\/changelog";/);
  assertRouteElement(
    "/changelog",
    "changelog",
    /changelog: <ExternalRedirect to=\{MARKETING_CHANGELOG_URL\} \/>/,
  );
});

test("legacy SPA image tools and legal routes redirect to the marketing apex", () => {
  assert.match(
    appSource,
    /const MARKETING_IMAGE_TOOLS_URL = "https:\/\/berryon\.art\/image-tools";/,
  );
  assert.match(appSource, /const MARKETING_PRIVACY_URL = "https:\/\/berryon\.art\/privacy";/);
  assert.match(appSource, /const MARKETING_TERMS_URL = "https:\/\/berryon\.art\/terms";/);
  assertRouteElement(
    "/image-tools",
    "imageTools",
    /imageTools: <ExternalRedirect to=\{MARKETING_IMAGE_TOOLS_URL\} \/>/,
  );
  assertRouteElement(
    "/privacy",
    "privacy",
    /privacy: <ExternalRedirect to=\{MARKETING_PRIVACY_URL\} \/>/,
  );
  assertRouteElement("/terms", "terms", /terms: <ExternalRedirect to=\{MARKETING_TERMS_URL\} \/>/);
});

test("home page is only registered at its session-aware app route", () => {
  assert.doesNotMatch(appSource, /function LegacyHomeRedirect\(\)/);
  assert.doesNotMatch(appSource, /path="\/home"/);
  assertRouteElement("/app", "home", /home: loadingPage\(<HomePage \/>\)/);
  assert.equal(matchRoutes(appRoutes(), "/home")?.at(-1)?.route.id, "notFound");
});

test("app-owned base paths redirect to live app routes", () => {
  assertRouteElement(
    "/canvas",
    "legacyCanvasBase",
    /legacyCanvasBase: <Navigate to=\{ROUTES\.PROJECTS\} replace \/>/,
  );
  assertRouteElement(
    "/brand-setup",
    "legacyBrandSetupBase",
    /legacyBrandSetupBase: <Navigate to=\{ROUTES\.PROJECTS\} replace \/>/,
  );
  assertRouteElement(
    "/u",
    "legacyProfileBase",
    /legacyProfileBase: <Navigate to=\{ROUTES\.HOME\} replace \/>/,
  );
});

test("explore index route is protected by the app layout", () => {
  assert.deepEqual(
    matchRoutes(appRoutes(), "/explore")?.map(({ route }) => route.id),
    ["appLayout", "explore"],
  );
  assert.match(appSource, /appLayout: <AppLayout \/>/);
  assert.match(appSource, /explore: loadingPage\(<ExplorePage \/>\)/);
});

test("canvas new route is protected by the canvas layout before wildcard redirects", () => {
  assert.deepEqual(
    matchRoutes(appRoutes(), "/canvas/new")?.map(({ route }) => route.id),
    ["canvasLayout", "canvasNew"],
  );
  assert.match(appSource, /canvasLayout: <CanvasLayout \/>/);
  assert.match(appSource, /canvasNew: loadingPage\(<CanvasNewPage \/>\)/);
  assertRouteElement(
    "/canvas/old/nested",
    "legacyCanvas",
    /legacyCanvas: <Navigate to=\{ROUTES\.PROJECTS\} replace \/>/,
  );
});

test("invalid nested app paths redirect to live app routes", () => {
  assertRouteElement(
    "/projects/old/nested",
    "legacyProjects",
    /legacyProjects: <Navigate to=\{ROUTES\.PROJECTS\} replace \/>/,
  );
  assertRouteElement(
    "/canvas/old/nested",
    "legacyCanvas",
    /legacyCanvas: <Navigate to=\{ROUTES\.PROJECTS\} replace \/>/,
  );
  assertRouteElement(
    "/brand-setup/old/nested",
    "legacyBrandSetup",
    /legacyBrandSetup: <Navigate to=\{ROUTES\.PROJECTS\} replace \/>/,
  );
  assertRouteElement(
    "/explore/old/nested",
    "legacyExplore",
    /legacyExplore: <Navigate to=\{ROUTES\.EXPLORE\} replace \/>/,
  );
  assertRouteElement(
    "/u/old/nested",
    "legacyProfile",
    /legacyProfile: <Navigate to=\{ROUTES\.HOME\} replace \/>/,
  );
});
