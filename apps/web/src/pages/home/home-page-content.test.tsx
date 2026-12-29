import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { projects } from "@/locales/en/projects";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
let requests: string[] = [];
globalThis.fetch = (input) => {
  requests.push(String(input instanceof Request ? input.url : input));
  return new Promise<Response>(() => {});
};
const { act, cleanup, render } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { MemoryRouter } = await import("react-router");
const { HomePageContent } = await import("./home-page-content");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { projects } } });
afterEach(() => {
  cleanup();
  requests = [];
});
after(() => {
  globalThis.fetch = originalFetch;
  dom.restore();
});

async function renderHome(selfHostMode: boolean) {
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <HomePageContent isAuthenticated={false} selfHostMode={selfHostMode} />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
  await act(async () => {});
  return view;
}

test("the hosted signed-out home keeps the Skills and Showcase tabs", async () => {
  const view = await renderHome(false);
  assert.ok(view.getByRole("tab", { name: projects.home.tabs.showcase }));
  assert.ok(view.getByRole("heading", { name: projects.home.skills.title }));
});

test("the self-hosted home shows skills without tabs or any Explore request", async () => {
  const view = await renderHome(true);
  assert.equal(view.queryByRole("tablist"), null);
  assert.ok(view.getByRole("heading", { name: projects.home.skills.title }));
  assert.deepEqual(
    requests.filter((url) => url.includes("explore")),
    [],
  );
});

async function renderSignedInHome(selfHostMode: boolean) {
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <HomePageContent isAuthenticated selfHostMode={selfHostMode} />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
  await act(async () => {});
  return view;
}

const keyRequests = () => requests.filter((url) => url.includes("/api/byok"));

test("only the self-hosted home asks which API keys are configured", async () => {
  await renderSignedInHome(false);
  assert.equal(keyRequests().length, 0);
  cleanup();
  await renderSignedInHome(true);
  assert.equal(keyRequests().length, 1);
});
