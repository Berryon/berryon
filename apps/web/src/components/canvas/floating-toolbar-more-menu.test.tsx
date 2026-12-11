import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider, initReactI18next } = await import("react-i18next");
const { TooltipProvider } = await import("@/components/ui/tooltip");
const { FloatingToolbarSplitLayersButton } = await import("./floating-toolbar-more-menu");

const i18n = createInstance();
await i18n.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  ns: ["canvas", "common"],
  defaultNS: "canvas",
  resources: { en: { canvas: {}, common: {} } },
  react: { useSuspense: false },
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});
after(() => dom.restore());

test("FloatingToolbarSplitLayersButton triggers split in 1 click without a menu and renders billing help icon", () => {
  let decomposeClicks = 0;
  const { container, getByRole } = render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(
        TooltipProvider,
        null,
        React.createElement(FloatingToolbarSplitLayersButton, {
          compact: false,
          buttonClassName: "toolbar-btn",
          isDecomposing: false,
          onDecompose: () => {
            decomposeClicks += 1;
          },
        }),
      ),
    ),
  );

  const primaryButton = getByRole("button", { name: "imageTools.splitLayers" });
  assert.equal(primaryButton.getAttribute("aria-haspopup"), null);
  fireEvent.click(primaryButton);
  assert.equal(decomposeClicks, 1);

  const billingHelp = container.querySelector("[data-split-layers-billing-help]");
  assert.ok(billingHelp);
  assert.equal(billingHelp.getAttribute("aria-label"), "floatingToolbar.decomposeBillingAria");
});
