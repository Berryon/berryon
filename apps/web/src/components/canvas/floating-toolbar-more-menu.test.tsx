import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { quoteNanoBanana3DecomposeMicroUsd } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider, initReactI18next } = await import("react-i18next");
const { TooltipProvider } = await import("@/components/ui/tooltip");
const { FloatingToolbarSplitLayersButton } = await import("./floating-toolbar-more-menu");

const { env } = await import("@/env");
const { installDesktopAccount, signedInAccount } = await import(
  "@/lib/desktop-account-test-harness"
);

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
          onDecompose: (approval?: number) => {
            assert.equal(approval, quoteNanoBanana3DecomposeMicroUsd({}).microUsd);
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

test("vectorize appears beside compress in File with the same free label", async () => {
  const { FloatingToolbarMoreMenu } = await import("./floating-toolbar-more-menu");
  const noop = () => {};
  let clicks = 0;
  const ui = render(
    <I18nextProvider i18n={i18n}>
      <TooltipProvider>
        <FloatingToolbarMoreMenu
          compact={false}
          buttonClassName=""
          isVideo={false}
          isSaving={false}
          canSaveToAssets={false}
          onExpand={noop}
          onEraser={noop}
          onEditText={noop}
          onMotion={noop}
          onVectorize={() => clicks++}
          onCrop={noop}
          onAdjust={noop}
          onFlipHorizontal={noop}
          onFlipVertical={noop}
          onRotate90={noop}
          onMockup={noop}
          onCompress={noop}
          onPreview={noop}
          onCopy={noop}
          onSaveToAssets={noop}
        />
      </TooltipProvider>
    </I18nextProvider>,
  );
  fireEvent.keyDown(ui.getByRole("button", { name: "floatingToolbar.more" }), { key: "Enter" });
  const item = await ui.findByTestId("more-menu-vectorize");
  assert.equal(item.textContent, "floatingToolbar.vectorizefloatingToolbar.compressNoCredits");
  assert.equal(
    item.previousElementSibling?.textContent,
    "floatingToolbar.compressfloatingToolbar.compressNoCredits",
  );
  assert.equal(
    item.previousElementSibling?.previousElementSibling?.textContent,
    "floatingToolbar.fileGroup",
  );
  fireEvent.click(item);
  await waitFor(() => assert.equal(clicks, 1));
});

test("the desktop app shows and approves the split price only with Cloud", () => {
  const selfHost = env.VITE_SELF_HOST_MODE;
  env.VITE_SELF_HOST_MODE = true;
  const desktop = installDesktopAccount(signedInAccount);
  const approvals: Array<number | undefined> = [];
  try {
    for (const aiSource of ["cloud", "byok"] as const) {
      desktop.publish({ ...signedInAccount, aiSource });
      const { getByRole, unmount } = render(
        <I18nextProvider i18n={i18n}>
          <TooltipProvider>
            <FloatingToolbarSplitLayersButton
              compact={false}
              buttonClassName=""
              isDecomposing={false}
              onDecompose={(approval) => approvals.push(approval)}
            />
          </TooltipProvider>
        </I18nextProvider>,
      );
      fireEvent.click(getByRole("button", { name: "imageTools.splitLayers" }));
      unmount();
    }
  } finally {
    desktop.remove();
    env.VITE_SELF_HOST_MODE = selfHost;
  }
  assert.deepEqual(approvals, [quoteNanoBanana3DecomposeMicroUsd({}).microUsd, undefined]);
});
