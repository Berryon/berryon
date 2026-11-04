import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type {
  NodeFlowImageEditSize,
  NodeFlowImageEditSource,
} from "@/lib/node-flow-image-edit-types";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowResizeDialog } = await import("./image-resize-dialog");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const source: NodeFlowImageEditSource = {
  nodeId: "node-1",
  url: "https://media.berryon.art/image.png",
  width: 800,
  height: 400,
  title: "Image",
};

const calls: string[] = [];
const confirms: NodeFlowImageEditSize[] = [];
let confirmImpl: (size: NodeFlowImageEditSize) => Promise<void> = async () => {};

function renderDialog(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowResizeDialog, {
        open: true,
        source,
        onOpenChange: (open: boolean) => calls.push(`open:${open}`),
        onConfirm: (size: NodeFlowImageEditSize) => {
          confirms.push(size);
          return confirmImpl(size);
        },
        ...overrides,
      } as never),
    ),
  );
}

function widthInput() {
  return screen.getByRole("spinbutton", { name: nodeFlowEn.imageTools.width }) as HTMLInputElement;
}
function heightInput() {
  return screen.getByRole("spinbutton", { name: nodeFlowEn.imageTools.height }) as HTMLInputElement;
}
function applyButton() {
  return screen.getByRole("button", { name: nodeFlowEn.imageTools.apply });
}

beforeEach(() => {
  calls.length = 0;
  confirms.length = 0;
  confirmImpl = async () => {};
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("closed dialogs and missing sources render nothing", () => {
  const first = renderDialog({ open: false });
  assert.equal(first.container.querySelector("[role='dialog']"), null);
  cleanup();
  const second = renderDialog({ source: null });
  assert.equal(second.container.querySelector("[role='dialog']"), null);
});

test("the dialog starts with the source size and a locked aspect ratio", () => {
  renderDialog();
  assert.ok(screen.getByRole("dialog"));
  assert.equal(widthInput().value, "800");
  assert.equal(heightInput().value, "400");
  assert.equal(
    (
      screen.getByRole("switch", { name: nodeFlowEn.imageTools.lockAspect }) as HTMLElement
    ).getAttribute("aria-checked"),
    "true",
  );
});

test("a locked aspect ratio updates the height from the width", () => {
  renderDialog();
  fireEvent.change(widthInput(), { target: { value: "400" } });
  assert.equal(heightInput().value, "200");
  fireEvent.change(heightInput(), { target: { value: "100" } });
  assert.equal(widthInput().value, "200");
});

test("unlocking allows independent width and height edits", () => {
  renderDialog();
  fireEvent.click(screen.getByRole("switch", { name: nodeFlowEn.imageTools.lockAspect }));
  fireEvent.change(widthInput(), { target: { value: "400" } });
  assert.equal(heightInput().value, "400");
  fireEvent.change(heightInput(), { target: { value: "300" } });
  assert.equal(widthInput().value, "400");
});

test("invalid sizes show an alert and disable apply", () => {
  renderDialog();
  fireEvent.change(widthInput(), { target: { value: "0" } });
  assert.ok(screen.getByRole("alert"));
  assert.equal((applyButton() as HTMLButtonElement).disabled, true);
});

test("applying submits the validated size", async () => {
  renderDialog();
  fireEvent.change(widthInput(), { target: { value: "640" } });
  assert.equal(heightInput().value, "320");
  fireEvent.click(applyButton());
  await waitFor(() => assert.deepEqual(confirms, [{ width: 640, height: 320 }]));
});

test("a failed resize offers a retry and then succeeds", async () => {
  let attempts = 0;
  confirmImpl = async () => {
    attempts += 1;
    if (attempts === 1) throw new Error("upload failed");
  };
  renderDialog();
  fireEvent.click(applyButton());
  const alert = await screen.findByRole("alert");
  assert.match(alert.textContent ?? "", /could not resize the image/i);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.imageTools.retry }));
  await waitFor(() => assert.equal(attempts, 2));
  assert.equal(screen.queryByRole("alert"), null);
  // Both attempts submit the same validated size and the dialog is no longer busy.
  assert.deepEqual(confirms, [
    { width: 800, height: 400 },
    { width: 800, height: 400 },
  ]);
  assert.equal(applyButton().getAttribute("aria-busy"), "false");
});

test("cancel requests closing without confirming", () => {
  renderDialog();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.imageTools.cancel }));
  assert.deepEqual(calls, ["open:false"]);
  assert.deepEqual(confirms, []);
});
