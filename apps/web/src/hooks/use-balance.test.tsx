import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDesktopAccount, signedInAccount } from "@/lib/desktop-account-test-harness";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useBalance } = await import("./use-balance");
after(() => {
  cleanup();
  dom.restore();
});

test("Cloud mode uses the Berryon balance instead of the local user's", () => {
  const view = renderHook(() => useBalance({ balanceMicroUsd: 1 }));
  assert.equal(view.result.current, 1);
  const desktop = installDesktopAccount(signedInAccount);
  act(() => desktop.publish(signedInAccount));
  assert.equal(view.result.current, 12_400_000);
  act(() => desktop.publish({ ...signedInAccount, balanceMicroUsd: null }));
  assert.equal(view.result.current, undefined);
  act(() => desktop.publish({ ...signedInAccount, aiSource: "byok" }));
  assert.equal(view.result.current, 1);
  act(() => desktop.remove());
});
