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

test("pricing, changelog, and legal pages use content chrome instead of public marketing chrome", () => {
  assert.match(appSource, /import \{ ContentLayout \} from "\.\/layouts\/content-layout";/);
  assert.match(
    appSource,
    /<Route element=\{<ContentLayout \/>\}>[\s\S]*path=\{ROUTES\.PRICING\}[\s\S]*path=\{ROUTES\.CHANGELOG\}[\s\S]*path=\{ROUTES\.PRIVACY\}[\s\S]*path=\{ROUTES\.TERMS\}/,
  );
});
