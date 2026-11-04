import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { NodeFlowImageEditSource } from "@/lib/node-flow-image-edit-types";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowCropDialog } = await import("./image-crop-dialog");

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
const confirms: { x: number; y: number; w: number; h: number }[] = [];
let confirmImpl: (rect: { x: number; y: number; w: number; h: number }) => Promise<void> =
  async () => {};

function renderDialog(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowCropDialog, {
        open: true,
        source,
        onOpenChange: (open: boolean) => calls.push(`open:${open}`),
        onConfirm: (rect: { x: number; y: number; w: number; h: number }) => {
          confirms.push(rect);
          return confirmImpl(rect);
        },
        ...overrides,
      } as never),
    ),
  );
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

test("the dialog renders the crop stage, handles and footer actions", () => {
  renderDialog();
  const dialog = screen.getByRole("dialog");
  assert.ok(screen.getByText(nodeFlowEn.imageTools.cropTitle));
  assert.ok(dialog.querySelector(".nf-crop-frame"));
  const handles = dialog.querySelectorAll(".nf-crop-handle");
  assert.equal(handles.length, 8);
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.imageTools.handleTopLeft }));
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.imageTools.cancel }));
  assert.ok(applyButton());
});

test("choosing a ratio updates the trigger label", () => {
  renderDialog();
  const trigger = screen.getByRole("button", { name: nodeFlowEn.imageTools.ratioFree });
  fireEvent.pointerDown(trigger);
  fireEvent.click(screen.getByRole("menuitemradio", { name: nodeFlowEn.imageTools.ratioOriginal }));
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.imageTools.ratioOriginal }));
});

test("apply submits the normalized crop rectangle", async () => {
  renderDialog();
  fireEvent.click(applyButton());
  await waitFor(() => assert.equal(confirms.length, 1));
  const rect = confirms[0] as { x: number; y: number; w: number; h: number };
  // The default session crops the whole image.
  assert.deepEqual(rect, { x: 0, y: 0, w: 1, h: 1 });
  assert.ok(rect.w > 0 && rect.w <= 1);
  assert.ok(rect.h > 0 && rect.h <= 1);
  assert.ok(rect.x >= 0 && rect.x + rect.w <= 1);
  assert.ok(rect.y >= 0 && rect.y + rect.h <= 1);
});

test("pending apply disables cancel and marks the action busy", async () => {
  let resolve: (() => void) | undefined;
  confirmImpl = () =>
    new Promise<void>((done) => {
      resolve = done;
    });
  renderDialog();
  fireEvent.click(applyButton());
  const processing = await screen.findByRole("button", { name: nodeFlowEn.imageTools.processing });
  assert.equal(processing.getAttribute("aria-busy"), "true");
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.imageTools.cancel }) as HTMLButtonElement)
      .disabled,
    true,
  );
  resolve?.();
  await waitFor(() => assert.equal(applyButton().getAttribute("aria-busy"), "false"));
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.imageTools.cancel }) as HTMLButtonElement)
      .disabled,
    false,
  );
  assert.equal(screen.queryByRole("button", { name: nodeFlowEn.imageTools.processing }), null);
});

test("a failed crop offers a retry that succeeds", async () => {
  let attempts = 0;
  confirmImpl = async () => {
    attempts += 1;
    if (attempts === 1) throw new Error("crop failed");
  };
  renderDialog();
  fireEvent.click(applyButton());
  const alert = await screen.findByRole("alert");
  assert.match(alert.textContent ?? "", /could not crop the image/i);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.imageTools.retry }));
  await waitFor(() => assert.equal(attempts, 2));
  assert.equal(screen.queryByRole("alert"), null);
  await waitFor(() => assert.equal(applyButton().getAttribute("aria-busy"), "false"));
  assert.equal(screen.queryByRole("button", { name: nodeFlowEn.imageTools.processing }), null);
});

test("cancel closes without confirming", () => {
  renderDialog();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.imageTools.cancel }));
  assert.deepEqual(calls, ["open:false"]);
  assert.deepEqual(confirms, []);
});
