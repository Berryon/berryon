import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { settings } from "@/locales/en/settings";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
globalThis.fetch = () => new Promise<Response>(() => {});
const { cleanup, render } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { AccountTab } = await import("./account-tab");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { settings } } });
afterEach(cleanup);
after(() => {
  globalThis.fetch = originalFetch;
  dom.restore();
});

const { account } = settings;

function renderTab(selfHostMode: boolean) {
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <AccountTab selfHostMode={selfHostMode} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

test("public creator profile fields appear only on the hosted product", () => {
  for (const selfHostMode of [false, true]) {
    const view = renderTab(selfHostMode);
    for (const label of [account.name, account.email]) assert.ok(view.getByLabelText(label));
    assert.ok(view.getByText(account.timezone));
    for (const label of [account.handle, account.bio, account.website]) {
      assert.equal(view.queryByLabelText(label) === null, selfHostMode, label);
    }
    view.unmount();
  }
});
