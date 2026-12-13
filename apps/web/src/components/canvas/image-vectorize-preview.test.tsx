import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { toolbarExtras as en } from "@/locales/en/canvas-toolbar-extras";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider, initReactI18next } = await import("react-i18next");
const { ImageVectorizePreview } = await import("./image-vectorize-preview");

const i18n = createInstance();
await i18n.use(initReactI18next).init({
  lng: "en",
  ns: ["canvas"],
  defaultNS: "canvas",
  resources: { en: { canvas: { floatingToolbar: en } } },
  react: { useSuspense: false },
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});
after(() => dom.restore());

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M0 0h64v64H0z"/></svg>';

function renderPreview(transparentBackground = false) {
  return render(
    <I18nextProvider i18n={i18n}>
      <ImageVectorizePreview
        url="data:image/png;base64,YQ=="
        svgText={SVG}
        progress={null}
        transparentBackground={transparentBackground}
      />
    </I18nextProvider>,
  );
}

test("split slider supports pointer drag and keyboard navigation across 0..100%", () => {
  const ui = renderPreview();
  const stage = ui.getByTestId("vectorize-preview-stage");
  stage.getBoundingClientRect = () => new DOMRect(0, 0, 400, 200);
  const slider = ui.getByRole("slider", { name: en.vectorizeSplitHandle });
  assert.equal(slider.getAttribute("aria-valuenow"), "50");

  fireEvent.pointerDown(slider, { pointerId: 1, clientX: 200 });
  fireEvent.pointerMove(slider, { pointerId: 1, clientX: 100 });
  fireEvent.pointerUp(slider, { pointerId: 1, clientX: 100 });
  assert.equal(slider.getAttribute("aria-valuenow"), "25");
  assert.equal(slider.style.left, "25%");

  fireEvent.keyDown(slider, { key: "ArrowRight", shiftKey: true });
  assert.equal(slider.getAttribute("aria-valuenow"), "35");
  fireEvent.keyDown(slider, { key: "ArrowUp" });
  assert.equal(slider.getAttribute("aria-valuenow"), "40");
  fireEvent.keyDown(slider, { key: "ArrowDown" });
  assert.equal(slider.getAttribute("aria-valuenow"), "35");
  fireEvent.keyDown(slider, { key: "Home" });
  assert.equal(slider.getAttribute("aria-valuenow"), "0");
  fireEvent.keyDown(slider, { key: "End" });
  assert.equal(slider.getAttribute("aria-valuenow"), "100");

  // Zoom change terminates active split drag cleanly
  fireEvent.pointerDown(slider, {
    pointerId: 7,
    button: 0,
    pointerType: "mouse",
    isPrimary: true,
    clientX: 200,
  });
  fireEvent.click(ui.getByRole("button", { name: "2x" }));
  fireEvent.pointerMove(slider, { pointerId: 7, clientX: 380 });
  fireEvent.pointerUp(slider, { pointerId: 7, clientX: 380 });
  assert.equal(slider.getAttribute("aria-valuenow"), "50");
});

test("zoomed stage grab-pans within object-contain bounds, guards gestures, supports keyboard pan, and re-clamps on resize", () => {
  const ui = renderPreview();
  const stage = ui.getByTestId("vectorize-preview-stage");
  let rect = new DOMRect(0, 0, 200, 200);
  stage.getBoundingClientRect = () => rect;

  fireEvent.click(ui.getByRole("button", { name: "2x" }));
  fireEvent.pointerDown(stage, {
    pointerId: 2,
    button: 0,
    isPrimary: true,
    clientX: 100,
    clientY: 100,
  });
  fireEvent.pointerMove(stage, { pointerId: 2, clientX: 180, clientY: 140 });
  fireEvent.pointerUp(stage, { pointerId: 2, clientX: 180, clientY: 140 });
  assert.equal(
    ui.getByAltText(en.vectorize_vector).parentElement?.style.transform,
    "translate(80px, 40px) scale(2)",
  );

  // Secondary touch and secondary pen pointers must both be ignored, and dragging past edge clamps to max 100px
  for (const pointerType of ["touch", "pen"] as const) {
    fireEvent.pointerDown(stage, {
      pointerId: pointerType === "touch" ? 9 : 10,
      button: 0,
      pointerType,
      isPrimary: false,
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerMove(stage, {
      pointerId: pointerType === "touch" ? 9 : 10,
      clientX: 250,
      clientY: 250,
    });
    fireEvent.pointerUp(stage, {
      pointerId: pointerType === "touch" ? 9 : 10,
      clientX: 250,
      clientY: 250,
    });
  }
  assert.equal(
    ui.getByAltText(en.vectorize_vector).parentElement?.style.transform,
    "translate(80px, 40px) scale(2)",
  );

  fireEvent.pointerDown(stage, {
    pointerId: 3,
    button: 0,
    isPrimary: true,
    clientX: 100,
    clientY: 100,
  });
  fireEvent.pointerMove(stage, { pointerId: 3, clientX: 300, clientY: 300 });
  fireEvent.pointerUp(stage, { pointerId: 3, clientX: 300, clientY: 300 });
  assert.equal(
    ui.getByAltText(en.vectorize_vector).parentElement?.style.transform,
    "translate(100px, 100px) scale(2)",
  );

  // Pointer cancel reverts to drag start pan
  fireEvent.pointerDown(stage, {
    pointerId: 4,
    button: 0,
    isPrimary: true,
    clientX: 100,
    clientY: 100,
  });
  fireEvent.pointerMove(stage, { pointerId: 4, clientX: 20, clientY: 20 });
  fireEvent.pointerCancel(stage, { pointerId: 4 });
  assert.equal(
    ui.getByAltText(en.vectorize_vector).parentElement?.style.transform,
    "translate(100px, 100px) scale(2)",
  );

  // Resize to landscape 400x200 where 64x64 fitted width*2 is 400 -> horizontal pan clamps to 0
  rect = new DOMRect(0, 0, 400, 200);
  fireEvent(window, new window.Event("resize"));
  assert.equal(
    ui.getByAltText(en.vectorize_vector).parentElement?.style.transform,
    "translate(0px, 100px) scale(2)",
  );

  // Keyboard pan at 2x and 4x drag interrupted by switching to 1x
  fireEvent.keyDown(stage, { key: "ArrowDown" });
  assert.equal(
    ui.getByAltText(en.vectorize_vector).parentElement?.style.transform,
    "translate(0px, 68px) scale(2)",
  );
  fireEvent.click(ui.getByRole("button", { name: "4x" }));
  fireEvent.pointerDown(stage, {
    pointerId: 5,
    button: 0,
    isPrimary: true,
    clientX: 100,
    clientY: 100,
  });
  fireEvent.pointerMove(stage, { pointerId: 5, clientX: 300, clientY: 100 });
  fireEvent.click(ui.getByRole("button", { name: "1x" }));
  fireEvent.pointerMove(stage, { pointerId: 5, clientX: 400, clientY: 100 });
  fireEvent.pointerUp(stage, { pointerId: 5, clientX: 400, clientY: 100 });
  assert.equal(ui.getByAltText(en.vectorize_vector).parentElement?.style.transform, "scale(1)");
});

test("mid-drag image load shrinks pan bounds immediately and cancels obsolete drags cleanly", () => {
  const ui = renderPreview();
  const stage = ui.getByTestId("vectorize-preview-stage");
  stage.getBoundingClientRect = () => new DOMRect(0, 0, 200, 200);

  fireEvent.click(ui.getByRole("button", { name: "2x" }));
  fireEvent.pointerDown(stage, {
    pointerId: 11,
    button: 0,
    pointerType: "mouse",
    isPrimary: true,
    clientX: 100,
    clientY: 100,
  });
  fireEvent.pointerMove(stage, { pointerId: 11, clientX: 190, clientY: 100 });
  assert.equal(
    ui.getByAltText(en.vectorize_vector).parentElement?.style.transform,
    "translate(90px, 0px) scale(2)",
  );

  // Portrait image loads mid-drag: fitted width*2 is 100px < 200px stage, so horizontal maxX becomes 0
  const original = ui.getByAltText(en.vectorize_original) as HTMLImageElement;
  Object.defineProperty(original, "naturalWidth", { configurable: true, value: 100 });
  Object.defineProperty(original, "naturalHeight", { configurable: true, value: 400 });
  fireEvent.load(original);
  assert.equal(ui.getByAltText(en.vectorize_vector).parentElement?.style.transform, "scale(2)");

  fireEvent.pointerMove(stage, { pointerId: 11, clientX: 200, clientY: 150 });
  assert.equal(ui.getByAltText(en.vectorize_vector).parentElement?.style.transform, "scale(2)");
  fireEvent.pointerCancel(stage, { pointerId: 11 });
  assert.equal(ui.getByAltText(en.vectorize_vector).parentElement?.style.transform, "scale(2)");
});

test("backdrop uses Void semantic tokens, auto-adapts to checkerboard when transparent, and honors manual choice", () => {
  const ui = renderPreview(false);
  const stage = ui.getByTestId("vectorize-preview-stage");
  const backdropPressed = (label: string) =>
    ui.getByRole("button", { name: label }).getAttribute("aria-pressed");
  assert.equal(backdropPressed(en.vectorize_dark), "true");
  assert.equal(stage.dataset.backdrop, "dark");
  assert.ok(stage.className.includes("bg-background"));

  ui.rerender(
    <I18nextProvider i18n={i18n}>
      <ImageVectorizePreview
        url="data:image/png;base64,YQ=="
        svgText={SVG}
        progress={null}
        transparentBackground
      />
    </I18nextProvider>,
  );
  assert.equal(backdropPressed(en.vectorize_checkerboard), "true");
  assert.equal(stage.dataset.backdrop, "checkerboard");

  fireEvent.click(ui.getByRole("button", { name: en.vectorize_light }));
  assert.equal(backdropPressed(en.vectorize_light), "true");
  assert.equal(stage.dataset.backdrop, "light");
  assert.ok(stage.className.includes("bg-foreground"));

  ui.rerender(
    <I18nextProvider i18n={i18n}>
      <ImageVectorizePreview
        url="data:image/png;base64,YQ=="
        svgText={SVG}
        progress={null}
        transparentBackground={false}
      />
    </I18nextProvider>,
  );
  assert.equal(backdropPressed(en.vectorize_light), "true");
});
