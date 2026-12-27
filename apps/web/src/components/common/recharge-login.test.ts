import assert from "node:assert/strict";
import test from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { getLoginRedirectTarget } from "@/pages/login-redirect";
import { readPricingDraft, rechargeLoginReturn } from "./recharge-login";

test("pricing login returns a prefill once and preserves other URL fields", (t) => {
  const dom = installDomTestGlobals();
  t.after(() => dom.restore());
  const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: dom.window.sessionStorage,
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "sessionStorage", previous);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  });
  for (const pathname of ["/pricing", "/zh-CN/pricing/", "/ko/pricing", "/ja/pricing"]) {
    const location = { pathname, search: "?ref=campaign", hash: "#top-up" };
    for (const amount of [5, 10, 29.95, 5000]) {
      const from = rechargeLoginReturn(location, amount);
      const path = getLoginRedirectTarget(from);
      const fallback = getLoginRedirectTarget(
        null,
        new URLSearchParams({ returnTo: path }).toString(),
      );
      assert.equal(fallback, path);
      assert.ok(!path.includes("topUpUsd="));
      const draft = readPricingDraft(new URL(path, "https://berryon.invalid"));
      assert.equal(draft?.amountText, String(amount));
      assert.deepEqual(draft?.cleanLocation, location);
      assert.equal(readPricingDraft(new URL(path, "https://berryon.invalid"))?.amountText, null);
      assert.equal(readPricingDraft(location), null);
    }
  }
});

test("unknown or duplicate draft tokens are removed without applying them", () => {
  for (const amount of ["", "500", "unknown", "a&topUpDraft=b"]) {
    const cleanLocation = { pathname: "/pricing", search: "", hash: "" };
    const draft = readPricingDraft({ ...cleanLocation, search: `?topUpDraft=${amount}` });
    assert.deepEqual(draft, { amountText: null, cleanLocation });
  }
});

test("dialogs outside pricing never carry or consume a pricing draft", () => {
  const location = { pathname: "/canvas/id", search: "?tab=1", hash: "#test" };
  assert.deepEqual(rechargeLoginReturn(location, 10), location);
  assert.equal(readPricingDraft({ ...location, search: "?topUpDraft=10" }), null);
  assert.deepEqual(rechargeLoginReturn({ ...location, pathname: "/login" }, 10), {
    pathname: "/app",
    search: "",
    hash: "",
  });
});
