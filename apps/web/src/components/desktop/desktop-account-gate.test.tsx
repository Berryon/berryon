import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import {
  installDesktopAccount,
  signedInAccount,
  signedOutAccount,
} from "@/lib/desktop-account-test-harness";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { common } from "@/locales/en/common";

const dom = installDomTestGlobals();
const { act, cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { useDesktopAccountStore } = await import("@/lib/desktop-account");
const { registerApiKeySettings } = await import("@/lib/api-keys");
const { DesktopAccountGate, getDesktopGateView } = await import("./desktop-account-gate");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { common } } });
const copy = common.desktopAccount;

let desktop = installDesktopAccount(signedInAccount);
let mounts = 0;
function App() {
  mounts += 1;
  return <input aria-label="Prompt" />;
}
async function open(state: typeof signedInAccount, read?: () => Promise<typeof signedInAccount>) {
  desktop = installDesktopAccount(state, read);
  useDesktopAccountStore.setState({ phase: "pending", account: null }, true);
  mounts = 0;
  const view = render(
    <I18nextProvider i18n={i18n}>
      <DesktopAccountGate>
        <App />
      </DesktopAccountGate>
    </I18nextProvider>,
  );
  assert.equal(mounts, 0, "the app must wait for the account");
  assert.equal(view.queryByRole("heading"), null, "no sign-in screen before the state is known");
  await act(async () => {});
  return view;
}
afterEach(() => {
  cleanup();
  desktop.remove();
});
after(() => dom.restore());

test("only a known, allowed account opens the app", () => {
  const view = (patch: Partial<typeof signedInAccount>) =>
    getDesktopGateView("ready", { ...signedInAccount, ...patch });
  assert.equal(getDesktopGateView("absent", null), "app");
  assert.equal(getDesktopGateView("pending", null), "loading");
  assert.equal(getDesktopGateView("failed", null), "failed");
  assert.equal(view({}), "app");
  assert.equal(view({ status: "loading" }), "loading");
  assert.equal(view({ status: "connecting" }), "sign-in");
  assert.equal(view({ status: "verification_required" }), "sign-in");
  assert.equal(view({ aiSourcePrompted: false }), "choose");
  for (const status of ["loading", "signed_out", "connecting"] as const)
    assert.equal(view({ required: false, status, aiSourcePrompted: false }), "app");
});

test("signed-in users go straight to the app", async () => {
  const view = await open(signedInAccount);
  assert.ok(view.getByLabelText("Prompt"));
  assert.equal(view.queryByRole("dialog"), null);
});

test("sign-in, cancel, a second attempt and Skip lead to the app", async () => {
  const view = await open(signedOutAccount);
  assert.ok(view.getByText(copy.signIn.local));
  desktop.effects.signIn = () => desktop.push({ status: "connecting" });
  desktop.effects.cancelSignIn = () => desktop.push({ status: "signed_out" });
  const click = (name: string) =>
    act(async () => {
      fireEvent.click(view.getByRole("button", { name }));
    });
  await click(copy.signIn.action);
  assert.ok(view.getByRole("heading", { name: copy.waiting.title }));
  await click(copy.waiting.cancel);
  await click(copy.signIn.action);
  await click(copy.waiting.again);
  assert.deepEqual(desktop.calls, ["signIn", "cancelSignIn", "signIn", "cancelSignIn", "signIn"]);
  assert.ok(view.getByRole("heading", { name: copy.waiting.title }));
  assert.equal(mounts, 0);

  await act(async () =>
    desktop.push({ ...signedInAccount, aiSource: null, aiSourcePrompted: false }),
  );
  assert.equal(mounts, 0);
  await click(copy.choose.skip);
  assert.equal(desktop.calls.at(-1), "setAiSource:");
  assert.ok(view.getByLabelText("Prompt"));
});

test("choosing keys opens the key settings once the app is there", async () => {
  const view = await open({ ...signedInAccount, aiSource: null, aiSourcePrompted: false });
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: copy.choose.keys.action }));
  });
  assert.ok(view.getByLabelText("Prompt"));
  let opened = 0;
  registerApiKeySettings(() => {
    opened += 1;
  })();
  assert.equal(opened, 1);
});

test("a choice that cannot be saved stays on the screen and says so", async () => {
  const view = await open({ ...signedInAccount, aiSource: null, aiSourcePrompted: false });
  desktop.failing.add("setAiSource");
  fireEvent.click(view.getByRole("button", { name: copy.choose.cloud.action }));
  await waitFor(() => assert.ok(view.getByText(copy.errors.failed)));
  assert.equal(mounts, 0);
});

test("a sign-out during work covers the app without losing typed text", async () => {
  const view = await open(signedInAccount);
  const prompt = view.getByLabelText("Prompt") as HTMLInputElement;
  prompt.value = "A quiet studio";
  act(() => desktop.push({ status: "signed_out", user: null }));
  assert.ok(view.getByRole("heading", { name: copy.signIn.title }));
  assert.equal(prompt.isConnected, true);
  act(() => desktop.push(signedInAccount));
  assert.equal(view.queryByRole("heading"), null);
  assert.equal((view.getByLabelText("Prompt") as HTMLInputElement).value, "A quiet studio");
});

test("every sign-in problem is explained", async () => {
  const view = await open({ ...signedOutAccount, error: "timeout" });
  assert.equal(view.getByRole("alert").textContent, copy.errors.timeout);
  act(() => desktop.push({ error: "client_outdated" }));
  assert.ok(view.getByRole("link", { name: copy.outdated.action }));
  act(() => desktop.push({ ...signedInAccount, status: "verification_required", offline: true }));
  assert.ok(view.getByRole("heading", { name: copy.verify.title }));
  assert.equal(view.getByRole("alert").textContent, copy.errors.network);
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: copy.verify.action }));
  });
  assert.deepEqual(desktop.calls, ["refresh"]);
});

test("an account that cannot be read offers another try", async () => {
  let reads = 0;
  const view = await open(signedInAccount, () => {
    reads += 1;
    return reads === 1 ? Promise.reject(new Error("ipc")) : Promise.resolve(signedInAccount);
  });
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: copy.loadFailed.action }));
  });
  assert.ok(view.getByLabelText("Prompt"));
});
