import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import {
  connectDesktopAccount,
  getAccountInitials,
  isDesktopCloud,
  refreshDesktopBalance,
  reopenSignIn,
  runDesktopAccount,
  useDesktopAccountStore,
} from "./desktop-account";
import {
  installDesktopAccount,
  signedInAccount,
  signedOutAccount,
} from "./desktop-account-test-harness";
import { installDomTestGlobals } from "./dom-test-setup";

const dom = installDomTestGlobals();
let desktop: ReturnType<typeof installDesktopAccount> | undefined;
afterEach(() => desktop?.remove());
after(() => dom.restore());
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test("reads the account once, then follows what the main process pushes", async () => {
  desktop = installDesktopAccount(signedOutAccount);
  const disconnect = connectDesktopAccount();
  await settle();
  assert.equal(useDesktopAccountStore.getState().account?.status, "signed_out");
  desktop.push({ status: "connecting" });
  assert.equal(useDesktopAccountStore.getState().account?.status, "connecting");
  disconnect();
  assert.equal(desktop.listeners.size, 0);
});

test("a slow first read cannot replace a newer pushed state", async () => {
  let resolve!: (state: typeof signedInAccount) => void;
  desktop = installDesktopAccount(
    signedInAccount,
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  connectDesktopAccount();
  desktop.push({ balanceMicroUsd: 5 });
  resolve(signedOutAccount);
  await settle();
  assert.equal(useDesktopAccountStore.getState().account?.balanceMicroUsd, 5);
});

test("a failed read is reported instead of opening the app", async () => {
  desktop = installDesktopAccount(signedInAccount, () => Promise.reject(new Error("ipc")));
  connectDesktopAccount();
  await settle();
  assert.equal(useDesktopAccountStore.getState().phase, "failed");
});

test("an app without the account bridge has no account", async () => {
  desktop = installDesktopAccount(signedInAccount);
  desktop.remove();
  connectDesktopAccount();
  assert.deepEqual(useDesktopAccountStore.getState(), { phase: "absent", account: null });
  assert.equal(await runDesktopAccount((bridge) => bridge.signIn()), false);
});

test("a rejected action resolves to false", async () => {
  desktop = installDesktopAccount(signedInAccount);
  desktop.failing.add("signOut");
  assert.equal(await runDesktopAccount((bridge) => bridge.signOut()), false);
  assert.equal(await runDesktopAccount((bridge) => bridge.refresh()), true);
});

test("reopening the browser replaces the waiting attempt", async () => {
  desktop = installDesktopAccount(signedOutAccount);
  await runDesktopAccount(reopenSignIn);
  assert.deepEqual(desktop.calls, ["cancelSignIn", "signIn"]);
});

test("the balance is read again only while Cloud pays for runs", () => {
  desktop = installDesktopAccount(signedInAccount);
  desktop.publish({ ...signedInAccount, aiSource: "byok" });
  refreshDesktopBalance();
  assert.equal(isDesktopCloud(), false);
  assert.deepEqual(desktop.calls, []);
  desktop.publish(signedInAccount);
  refreshDesktopBalance();
  assert.deepEqual(desktop.calls, ["refresh"]);
});

test("initials come from the name, then the email", () => {
  assert.equal(getAccountInitials({ name: "Mina Park Lee", email: "m@x.test" }), "MP");
  assert.equal(getAccountInitials({ name: "  ", email: "zoe@x.test" }), "Z");
  assert.equal(getAccountInitials({ name: "王小明", email: "w@x.test" }), "王");
});
