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
