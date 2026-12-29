import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, render } = await import("@testing-library/react");
const { env } = await import("@/env");
const { GoogleAnalytics } = await import("./google-analytics");

type AnalyticsGlobals = { dataLayer?: ArrayLike<unknown>[]; gtag?: unknown };
const page = dom.window as unknown as AnalyticsGlobals;
const originalId = env.VITE_GA_MEASUREMENT_ID;
env.VITE_GA_MEASUREMENT_ID = "G-TEST123";

afterEach(() => {
  cleanup();
  delete page.dataLayer;
  delete page.gtag;
});
after(() => {
  env.VITE_GA_MEASUREMENT_ID = originalId;
  dom.restore();
});

test("client-rendered app pages configure analytics once without the inline script", () => {
  const { rerender } = render(<GoogleAnalytics />);
  rerender(<GoogleAnalytics />);
  assert.equal(typeof page.gtag, "function");
  assert.deepEqual(
    page.dataLayer?.map((entry) => entry[0]),
    ["js", "config"],
  );
  assert.equal(page.dataLayer?.[1][1], "G-TEST123");
});

test("protected review pages stay unconfigured until the visitor leaves them", () => {
  const { rerender } = render(<GoogleAnalytics disabled />);
  assert.equal(page.gtag, undefined);
  rerender(<GoogleAnalytics />);
  assert.deepEqual(page.dataLayer?.[1][2], { anonymize_ip: true, page_referrer: "" });
});
