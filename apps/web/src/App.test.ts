import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const appSource = readFileSync(resolve(import.meta.dirname, "./App.tsx"), "utf8");

test("toaster mounts before checkout return handler so redirect toasts are not missed", () => {
  const toasterIndex = appSource.indexOf("<Toaster");
  const checkoutHandlerIndex = appSource.indexOf("<CheckoutReturnHandler");

  assert.ok(toasterIndex > -1);
  assert.ok(checkoutHandlerIndex > -1);
  assert.ok(toasterIndex < checkoutHandlerIndex);
});

test("Google One Tap prompt mounts inside the SPA shell", () => {
  assert.match(
    appSource,
    /import \{ GoogleOneTapPrompt \} from "\.\/components\/auth\/google-one-tap-prompt";/,
  );
  assert.match(appSource, /<GoogleOneTapPrompt \/>[\s\S]*<CheckoutReturnHandler \/>/);
});

test("pricing, changelog, and legal pages use content chrome instead of public marketing chrome", () => {
  assert.match(appSource, /import \{ ContentLayout \} from "\.\/layouts\/content-layout";/);
  assert.match(
    appSource,
    /<Route element=\{<ContentLayout \/>\}>[\s\S]*path=\{ROUTES\.PRICING\}[\s\S]*path=\{ROUTES\.CHANGELOG\}[\s\S]*path=\{ROUTES\.PRIVACY\}[\s\S]*path=\{ROUTES\.TERMS\}/,
  );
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
  assert.match(appSource, /const PricingPage = lazy\(\(\) =>[\s\S]*import\("\.\/pages\/pricing"\)/);
  assert.match(
    appSource,
    /const PrivacyPage = lazy\(async \(\) =>[\s\S]*import\("\.\/pages\/legal"\)/,
  );
  assert.match(
    appSource,
    /const TermsPage = lazy\(async \(\) =>[\s\S]*import\("\.\/pages\/legal"\)/,
  );
  assert.doesNotMatch(appSource, /import \{ AdminPage \} from "\.\/pages\/admin";/);
  assert.doesNotMatch(
    appSource,
    /import \{ ProjectsPage \} from "\.\/pages\/dashboard\/projects";/,
  );
  assert.doesNotMatch(appSource, /import \{ HomePage \} from "\.\/pages\/home\/index";/);
  assert.doesNotMatch(appSource, /import \{ PrivacyPage, TermsPage \} from "\.\/pages\/legal";/);
  assert.doesNotMatch(appSource, /import \{ PricingPage \} from "\.\/pages\/pricing";/);
});

test("home page is only registered at the root route", () => {
  assert.doesNotMatch(appSource, /function LegacyHomeRedirect\(\)/);
  assert.doesNotMatch(appSource, /path="\/home"/);
  assert.match(appSource, /path=\{ROUTES\.HOME\}/);
});
