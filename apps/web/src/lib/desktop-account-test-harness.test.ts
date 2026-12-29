import assert from "node:assert/strict";
import test, { after } from "node:test";
import { env } from "@/env";
import { runDesktopAccount, useDesktopAccountStore } from "./desktop-account";
import { installDesktopAccount, signedInAccount } from "./desktop-account-test-harness";
import { installDomTestGlobals } from "./dom-test-setup";

const dom = installDomTestGlobals();
after(() => dom.restore());

test("the fake bridge records calls, fails on request and cleans up", async () => {
  const desktop = installDesktopAccount(signedInAccount);
  desktop.publish(signedInAccount);
  assert.equal(await runDesktopAccount((bridge) => bridge.setAiSource("byok")), true);
  desktop.failing.add("refresh");
  assert.equal(await runDesktopAccount((bridge) => bridge.refresh()), false);
  assert.deepEqual(desktop.calls, ["setAiSource:byok", "refresh"]);
  desktop.remove();
  assert.equal(env.VITE_DESKTOP_MODE, false);
  assert.equal(useDesktopAccountStore.getState().account, null);
});
