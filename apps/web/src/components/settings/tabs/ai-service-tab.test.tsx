import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import {
  installDesktopAccount,
  signedInAccount,
  signedOutAccount,
} from "@/lib/desktop-account-test-harness";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { common } from "@/locales/en/common";
import { settings } from "@/locales/en/settings";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
globalThis.fetch = () => new Promise<Response>(() => {});
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { MemoryRouter } = await import("react-router");
const { SettingsModal } = await import("../settings-modal");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { settings, common } } });
const copy = settings.aiService;
const desktop = installDesktopAccount(signedInAccount);

function openSettings(
  tab: "account" | "billing" | "byok",
  state: Parameters<typeof desktop.publish>[0],
) {
  desktop.publish(state);
  desktop.calls.length = 0;
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <SettingsModal
            open
            activeTab={tab}
            onOpenChange={() => {}}
            onTabChange={() => {}}
            selfHostMode
          />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}
const publish = (state: typeof signedInAccount) => act(async () => desktop.publish(state));
async function click(element: HTMLElement) {
  await act(async () => {
    fireEvent.mouseDown(element);
    fireEvent.click(element);
  });
}
afterEach(cleanup);
after(() => {
  desktop.remove();
  globalThis.fetch = originalFetch;
  dom.restore();
});

test("a request for billing opens the Cloud balance, with top-up and usage in the browser", async () => {
  const view = openSettings("billing", signedInAccount);
  assert.ok(view.getByRole("heading", { name: settings.page.tabs.aiService }));
  assert.ok(view.getByText("$12.40"));
  await click(view.getByRole("button", { name: copy.topUp }));
  await click(view.getByRole("button", { name: copy.usage }));
  await click(view.getByRole("button", { name: copy.refresh }));
  assert.deepEqual(desktop.calls, ["openTopUp", "openUsage", "refresh"]);
});

test("an unknown balance is unavailable, never zero, and offline is stated calmly", async () => {
  const view = openSettings("byok", { ...signedInAccount, balanceMicroUsd: null, offline: true });
  assert.ok(view.getByText(copy.balanceUnknown));
  assert.equal(view.queryByText("$0.00"), null);
  assert.ok(view.getByText(copy.offline));
  await publish({ ...signedInAccount, balanceMicroUsd: 0 });
  assert.ok(view.getByText("$0.00"));
  assert.equal(view.queryByText(copy.offline), null);
});

test("the switch changes the source and shows the matching panel", async () => {
  const view = openSettings("byok", signedInAccount);
  await click(view.getByRole("tab", { name: copy.keys }));
  assert.deepEqual(desktop.calls, ["setAiSource:byok"]);
  await publish({ ...signedInAccount, aiSource: "byok" });
  assert.ok(view.getByText(settings.byok.lead));
});

test("after Skip neither side is selected", () => {
  const view = openSettings("byok", { ...signedInAccount, aiSource: null });
  assert.ok(view.getByText(copy.choose));
  for (const tab of view.getAllByRole("tab"))
    assert.equal(tab.getAttribute("aria-selected"), "false");
});

test("with an optional account, keys stay the default and Cloud asks to sign in first", async () => {
  const optional = { ...signedOutAccount, required: false };
  const view = openSettings("byok", optional);
  assert.ok(view.getByText(settings.byok.lead));
  await click(view.getByRole("tab", { name: copy.cloud }));
  assert.deepEqual(desktop.calls, []);
  await click(view.getByRole("button", { name: common.desktopAccount.signIn.action }));
  await publish({ ...optional, status: "connecting" });
  assert.ok(view.getByRole("button", { name: common.desktopAccount.waiting.again }));
  await publish({ ...signedInAccount, required: false, aiSource: null });
  assert.deepEqual(desktop.calls, ["signIn", "setAiSource:cloud"]);
});

test("the account tab shows the Berryon account and what signing out keeps", async () => {
  const view = openSettings("account", signedInAccount);
  assert.ok(view.getByText("Mina Park"));
  assert.ok(view.getByText("mina@example.test"));
  assert.ok(view.getByText(settings.berryonAccount.signOutHint));
  assert.equal(view.queryByLabelText(settings.account.name), null);
  await click(view.getByRole("button", { name: settings.berryonAccount.signOut }));
  assert.deepEqual(desktop.calls, ["signOut"]);
});

test("an optional account leaves the local profile where it was", () => {
  const view = openSettings("account", { ...signedOutAccount, required: false });
  assert.ok(view.getByText(settings.berryonAccount.signedOut));
  assert.ok(view.getByLabelText(settings.account.name));
});
