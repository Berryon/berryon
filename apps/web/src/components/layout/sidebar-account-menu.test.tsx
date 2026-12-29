import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { getFeatureGuideUrl } from "@/lib/feature-guide";
import { app } from "@/locales/en/app";
import { common } from "@/locales/en/common";
import { siteUrl } from "@/site/lib/routes";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { MemoryRouter, useLocation } = await import("react-router");
const { SidebarAccountMenu } = await import("./sidebar-account-menu");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { app, common } } });
afterEach(cleanup);
after(() => dom.restore());

function Location() {
  const { pathname, state } = useLocation();
  return (
    <output>
      {pathname} {state?.restoreMobileMenuFocus && "restore"}
    </output>
  );
}

async function openMenu(
  isAdmin: boolean,
  selfHostMode: boolean,
  mobile = false,
  desktopMode = false,
  balance?: number | null,
) {
  let closed = 0;
  let feedbackOpened = 0;
  const view = render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <SidebarAccountMenu
          expanded
          userInitials="S"
          userName="Sam"
          isAdmin={isAdmin}
          selfHostMode={selfHostMode}
          desktopMode={desktopMode}
          balance={balance}
          featureGuideUrl={selfHostMode ? undefined : getFeatureGuideUrl("sidebar")}
          mobile={mobile}
          navigationState={mobile ? { restoreMobileMenuFocus: true } : undefined}
          onBeforeAction={() => {
            closed++;
          }}
          onOpenSettings={() => {}}
          onOpenFeedback={() => {
            feedbackOpened++;
          }}
          onSignOut={() => {}}
        />
        <Location />
      </MemoryRouter>
    </I18nextProvider>,
  );
  fireEvent.keyDown(view.getByRole("button"), { key: "Enter" });
  await view.findByRole("menu");
  return {
    view,
    closed: () => closed,
    feedbackOpened: () => feedbackOpened,
    item: (name: string) => view.getByRole("menuitem", { name }),
  };
}

test("hosted account menu keeps guide attribution and external release link, without Admin for members", async () => {
  const { item, view } = await openMenu(false, false);
  assert.equal(view.queryByRole("menuitem", { name: "Admin" }), null);
  assert.equal(item("Feature Guide").getAttribute("href"), getFeatureGuideUrl("sidebar"));
  assert.equal(item("What's new").getAttribute("href"), siteUrl("/changelog"));
  assert.equal(item("What's new").getAttribute("target"), "_blank");
});

test("self-hosted accounts use local releases and omit hosted guides", async () => {
  const { item, view } = await openMenu(false, true);
  assert.equal(view.queryByRole("menuitem", { name: "Feature Guide" }), null);
  assert.equal(item("What's new").getAttribute("href"), "/releases");
  assert.equal(item("What's new").getAttribute("target"), null);
});

test("Admin is one direct link after Settings, with mobile focus restoration", async () => {
  const { item, view, closed } = await openMenu(true, false, true);
  assert.equal(view.queryByRole("tab"), null);
  const link = item("Admin");
  assert.equal(item("Settings").nextElementSibling, link);
  assert.equal(link.getAttribute("href"), "/admin");
  fireEvent.click(link);
  await waitFor(() =>
    assert.equal(view.container.querySelector("output")?.textContent, "/admin restore"),
  );
  assert.equal(closed(), 1);
});

test("hosted feedback opens the in-app dialog", async () => {
  const { item, feedbackOpened } = await openMenu(false, false);
  const feedback = item("Feedback");
  assert.equal(feedback.getAttribute("href"), null);
  fireEvent.click(feedback);
  await waitFor(() => assert.equal(feedbackOpened(), 1));
});

test("self-hosted feedback opens a GitHub issue in a new tab", async () => {
  const { item, feedbackOpened, closed } = await openMenu(false, true);
  const feedback = item("Feedback");
  assert.equal(feedback.getAttribute("href"), "https://github.com/Berryon/berryon/issues/new");
  assert.equal(feedback.getAttribute("target"), "_blank");
  assert.equal(feedback.getAttribute("rel"), "noopener noreferrer");
  fireEvent.click(feedback);
  assert.equal(closed(), 1);
  assert.equal(feedbackOpened(), 0);
});

test("the desktop app opens release notes in the browser", async () => {
  const { item } = await openMenu(false, true, false, true);
  assert.equal(
    item("What's new").getAttribute("href"),
    "https://github.com/Berryon/berryon/releases",
  );
  assert.equal(item("What's new").getAttribute("target"), "_blank");
});

test("the desktop menu shows the Berryon balance only when Cloud is used", async () => {
  const label = app.sidebar.balance;
  const cloud = await openMenu(false, true, false, true, 12_400_000);
  assert.match(
    cloud.view.getByRole("menuitem", { name: new RegExp(label) }).textContent!,
    /12\.40/,
  );
  cleanup();
  const unknown = await openMenu(false, true, false, true, null);
  assert.match(
    unknown.view.getByRole("menuitem", { name: new RegExp(label) }).textContent!,
    new RegExp(app.sidebar.balanceUnknown),
  );
  cleanup();
  const keys = await openMenu(false, true, false, true);
  assert.equal(keys.view.queryByRole("menuitem", { name: new RegExp(label) }), null);
});
