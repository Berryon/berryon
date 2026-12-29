import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { env } from "@/env";
import {
  installDesktopAccount,
  signedInAccount,
  signedOutAccount,
} from "./desktop-account-test-harness";
import { installDomTestGlobals } from "./dom-test-setup";

const dom = installDomTestGlobals();
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { isBillingEnabled, isPaidFromBalance, useBillingEnabled, useOwnKeys } = await import(
  "./billing-mode"
);
const { useCostLabel } = await import("./billing-display");
const { quoteNodeFlowTtsMicroUsd } = await import("./node-flow-tts");
const initial = env.VITE_SELF_HOST_MODE;
let desktop: ReturnType<typeof installDesktopAccount> | undefined;
afterEach(() => {
  cleanup();
  desktop?.remove();
  env.VITE_SELF_HOST_MODE = initial;
});
after(() => dom.restore());

test("hosted always bills and self-host never does", () => {
  env.VITE_SELF_HOST_MODE = false;
  assert.equal(isBillingEnabled(), true);
  env.VITE_SELF_HOST_MODE = true;
  assert.equal(isBillingEnabled(), false);
});

test("the desktop app shows prices only for Berryon Cloud, and follows a switch", () => {
  env.VITE_SELF_HOST_MODE = true;
  desktop = installDesktopAccount(signedInAccount);
  desktop.publish({ ...signedInAccount, aiSource: "byok" });
  const view = renderHook(() => ({ enabled: useBillingEnabled(), cost: useCostLabel()(42_000) }));
  assert.deepEqual(view.result.current, { enabled: false, cost: "" });
  assert.equal(quoteNodeFlowTtsMicroUsd("kokoro", 100), null);

  act(() => desktop?.publish(signedInAccount));
  assert.deepEqual(view.result.current, { enabled: true, cost: "$0.042" });
  assert.ok(quoteNodeFlowTtsMicroUsd("kokoro", 100));

  act(() => desktop?.publish({ ...signedOutAccount, aiSourcePrompted: true }));
  assert.deepEqual(view.result.current, { enabled: false, cost: "" });
});

test("personal keys are used in key mode and in builds where an account is optional", () => {
  env.VITE_SELF_HOST_MODE = true;
  desktop = installDesktopAccount(signedInAccount);
  const view = renderHook(useOwnKeys);
  assert.equal(view.result.current, true);
  for (const [aiSource, required, expected] of [
    ["cloud", true, false],
    ["byok", true, true],
    [null, true, false],
    [null, false, true],
  ] as const) {
    act(() => desktop?.publish({ ...signedInAccount, aiSource, required }));
    assert.equal(view.result.current, expected, `${aiSource} required=${required}`);
  }
});

test("the task records who paid, whatever the current source is", () => {
  env.VITE_SELF_HOST_MODE = true;
  assert.equal(isPaidFromBalance({ provider: "desktop_cloud" }), true);
  assert.equal(isPaidFromBalance({ provider: "fal" }), false);
  env.VITE_SELF_HOST_MODE = false;
  assert.equal(isPaidFromBalance({ provider: "fal" }), true);
});
