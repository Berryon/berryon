import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { settings } from "@/locales/en/settings";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
let requests: string[] = [];
globalThis.fetch = (input) => {
  requests.push(String(input instanceof Request ? input.url : input));
  return new Promise<Response>(() => {});
};
const { cleanup, render } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { MemoryRouter } = await import("react-router");
const { SettingsModal } = await import("./settings-modal");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { settings } } });
afterEach(() => {
  cleanup();
  requests = [];
});
after(() => {
  globalThis.fetch = originalFetch;
  dom.restore();
});

function openUsage(selfHostMode: boolean) {
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <SettingsModal
            open
            activeTab="usage"
            onOpenChange={() => {}}
            onTabChange={() => {}}
            selfHostMode={selfHostMode}
          />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

const usageRequests = () => requests.filter((url) => url.includes("usage"));

test("hosted settings keep the Usage tab and open it on request", () => {
  const view = openUsage(false);
  assert.ok(view.getByRole("button", { name: settings.page.tabs.usage }));
  assert.ok(view.getByRole("heading", { level: 3, name: settings.page.tabs.usage }));
});

test("self-hosted settings have no Usage tab, and a usage request shows Account", () => {
  const view = openUsage(true);
  assert.equal(view.queryByRole("button", { name: settings.page.tabs.usage }), null);
  assert.equal(view.queryByRole("button", { name: settings.page.tabs.billing }), null);
  assert.ok(view.getByRole("heading", { level: 3, name: settings.page.tabs.account }));
  assert.ok(view.getByLabelText(settings.account.name));
  assert.deepEqual(usageRequests(), []);
});
