import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { app } from "@/locales/en/app";
import { common } from "@/locales/en/common";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
globalThis.fetch = () => new Promise<Response>(() => {});
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { MemoryRouter } = await import("react-router");
const { SettingsProvider } = await import("@/components/settings/settings-context");
const { AppFrame } = await import("./app-frame");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { app, common } } });
afterEach(() => {
  cleanup();
  window.localStorage.clear();
});
after(() => {
  globalThis.fetch = originalFetch;
  dom.restore();
});

function renderFrame(selfHostMode: boolean) {
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <SettingsProvider>
            <AppFrame selfHostMode={selfHostMode}>content</AppFrame>
          </SettingsProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

test("the hosted shell opens the feedback dialog and has no example projects", async () => {
  const view = renderFrame(false);
  assert.equal(view.queryByRole("link", { name: app.sidebar.examples }), null);
  fireEvent.click(view.getByRole("button", { name: common.feedback.send }));
  assert.ok(await view.findByRole("alertdialog"));
});

test("the self-hosted shell links to examples and GitHub issues instead", () => {
  const view = renderFrame(true);
  const examples = view.getByRole("link", { name: app.sidebar.examples });
  assert.equal(examples.getAttribute("href"), "/examples/");
  const feedback = view.getByRole("link", { name: common.feedback.send });
  assert.equal(feedback.getAttribute("href"), "https://github.com/Berryon/berryon/issues/new");
  assert.equal(feedback.getAttribute("target"), "_blank");
  assert.equal(feedback.getAttribute("rel"), "noopener noreferrer");
  assert.equal(view.queryByRole("button", { name: common.feedback.send }), null);
});

test("the canvases sit under their own heading, and keep their names once collapsed", () => {
  const view = renderFrame(true);
  assert.ok(view.getByRole("heading", { name: app.sidebar.canvases }));
  fireEvent.click(view.getByRole("button", { name: app.sidebar.collapse }));
  assert.equal(view.queryByRole("heading", { name: app.sidebar.canvases }), null);
  assert.ok(view.getByRole("link", { name: app.sidebar.design }));
  cleanup();
  assert.ok(renderFrame(true).getByRole("button", { name: app.sidebar.expand }));
});

test("while the session is still loading, entries keep their own page and Video waits", () => {
  const view = renderFrame(true);
  const design = view.getByRole("link", { name: app.sidebar.design });
  assert.equal(design.getAttribute("href"), "/projects");
  assert.equal(view.queryByRole("link", { name: app.sidebar.video }), null);
});
