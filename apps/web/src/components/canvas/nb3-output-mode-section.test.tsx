import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider, initReactI18next } = await import("react-i18next");
const { Nb3EditableLayersPill } = await import("./nb3-output-mode-section");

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

test("Nb3EditableLayersPill reflects active state and triggers toggle on click", () => {
  let toggled = false;
  const { getByTestId, rerender } = render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(Nb3EditableLayersPill, {
        active: false,
        onToggle: () => {
          toggled = true;
        },
      }),
    ),
  );

  const pill = getByTestId("nb3-editable-layers-pill");
  assert.equal(pill.getAttribute("aria-pressed"), "false");
  fireEvent.click(pill);
  assert.equal(toggled, true);

  rerender(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(Nb3EditableLayersPill, {
        active: true,
        onToggle: () => {},
      }),
    ),
  );
  assert.equal(getByTestId("nb3-editable-layers-pill").getAttribute("aria-pressed"), "true");
});
