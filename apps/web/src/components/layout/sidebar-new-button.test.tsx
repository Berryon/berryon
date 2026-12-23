import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { ROUTES } from "@/lib/routes";
import { app as enApp } from "@/locales/en/app";

const dom = installDomTestGlobals();
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { MemoryRouter } = await import("react-router");
const { TooltipProvider } = await import("@/components/ui/tooltip");
const { SidebarNewButton } = await import("./sidebar-new-button");

const i18n = createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  resources: { en: { app: enApp } },
});

afterEach(cleanup);
after(() => dom.restore());

function renderUi(ui: React.ReactNode) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <TooltipProvider>{ui}</TooltipProvider>
      </MemoryRouter>
    </I18nextProvider>,
  );
}

function hrefOf(element: Element | null) {
  return element?.getAttribute("href") ?? null;
}

test("without Video, New links straight to a new design canvas and offers no chooser", () => {
  for (const expanded of [true, false]) {
    const view = renderUi(
      <SidebarNewButton expanded={expanded} canUseVideo={false} onNavigate={() => {}} />,
    );
    const link = view.getByRole("link", { name: "New" });
    assert.equal(hrefOf(link), ROUTES.CANVAS_NEW);
    assert.equal(view.container.querySelector("[aria-haspopup]"), null);
    assert.equal(view.container.querySelector("[data-sidebar-new-trigger]"), null);
    assert.equal(view.queryByText("Video"), null);
    view.unmount();
  }
});

test("with Video, New opens a chooser for Design and Video (Beta), in the sidebar and the rail", async () => {
  for (const expanded of [true, false]) {
    let navigations = 0;
    const view = renderUi(
      <SidebarNewButton
        expanded={expanded}
        canUseVideo={true}
        onNavigate={() => {
          navigations += 1;
        }}
      />,
    );
    const trigger = view.getByRole("button", { name: "New" });
    assert.equal(trigger.getAttribute("aria-haspopup"), "menu");
    assert.equal(view.queryByRole("menu"), null);

    await act(async () => {
      fireEvent.keyDown(trigger, { key: "Enter" });
    });
    const menu = await view.findByRole("menu");
    const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
    assert.deepEqual(items.map(hrefOf), [ROUTES.CANVAS_NEW, ROUTES.FLOW_NEW]);
    assert.match(items[0]?.textContent ?? "", /Design/);
    assert.match(items[0]?.textContent ?? "", /Images, posters, full campaign kits/);
    assert.match(items[1]?.textContent ?? "", /Video/);
    assert.match(items[1]?.textContent ?? "", /Beta/);

    await act(async () => {
      fireEvent.click(items[1] as Element);
    });
    assert.equal(navigations, 1);
    view.unmount();
  }
});
