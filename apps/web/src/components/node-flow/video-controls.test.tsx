import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowVideoControls } = await import("./video-controls");
const { DEFAULT_NODE_FLOW_VIDEO_SETTINGS } = await import("@/lib/node-flow-video-settings");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const changes: unknown[] = [];
const settings = { ...DEFAULT_NODE_FLOW_VIDEO_SETTINGS, duration: 5 };

function controlsElement(overrides: Record<string, unknown> = {}) {
  return React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(NodeFlowVideoControls, {
      settings,
      disabled: false,
      planTier: "pro",
      onChange: (next: unknown) => changes.push(next),
      ...overrides,
    } as never),
  );
}

function renderControls(overrides: Record<string, unknown> = {}) {
  return render(controlsElement(overrides));
}

beforeEach(() => {
  changes.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("video controls show the current model and parameter summary", () => {
  renderControls();
  assert.ok(screen.getByRole("combobox", { name: "Model" }));
  const params = screen.getByRole("button", { name: "Video settings" });
  assert.match(params.textContent ?? "", /Auto|16:9/);
  assert.match(params.textContent ?? "", /5s/);
});

test("disabled video settings disable the model and parameter triggers", () => {
  renderControls({ disabled: true });
  assert.equal(
    (screen.getByRole("combobox", { name: "Model" }) as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    (screen.getByRole("button", { name: "Video settings" }) as HTMLButtonElement).disabled,
    true,
  );
});

test("opening the parameter popover exposes mode, ratio, resolution and duration", () => {
  renderControls();
  fireEvent.click(screen.getByRole("button", { name: "Video settings" }));
  assert.ok(screen.getByRole("dialog", { name: "Video settings" }));
  for (const label of ["Generation mode", "Aspect ratio", "Duration"]) {
    assert.ok(screen.getByText(label), label);
  }
  // Resolution is only rendered for models that declare supportedResolutions; the default
  // model does not, so the conditional branch must stay absent.
  assert.equal(screen.queryByText("Resolution"), null);
});

test("opening the model select lists every video model and marks the current one", () => {
  renderControls({ planTier: "free" });
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Model" }), { key: "ArrowDown" });
  const options = screen.getAllByRole("option");
  // Radix also renders a hidden native select for form semantics, so option nodes are duplicated;
  // assert on the unique model labels rather than the raw node count.
  const labels = new Set(options.map((option) => option.textContent ?? ""));
  assert.equal(labels.size, 10);
  const selected = options.filter(
    (option) =>
      option.getAttribute("aria-selected") === "true" ||
      option.getAttribute("data-state") === "checked",
  );
  assert.equal(selected.length, 1);
  // Every registered video model currently requires the free tier, so the disabled-by-plan
  // branch is not exercisable with the current registry (documented in the evidence md).
});

const SEEDANCE_SETTINGS = {
  model: "seedance-2.0",
  mode: "text",
  duration: 5,
  aspectRatio: "16:9",
  resolution: "720p",
  audio: true,
};

function openParameters() {
  fireEvent.click(screen.getByRole("button", { name: "Video settings" }));
  return screen.getByRole("dialog", { name: "Video settings" });
}

test("video triggers expose locale-independent acceptance hooks", () => {
  renderControls({ settings: SEEDANCE_SETTINGS });
  const model = screen.getByRole("combobox", { name: "Model" });
  assert.equal(model.getAttribute("data-video-model-trigger"), "true");
  const params = screen.getByRole("button", { name: "Video settings" });
  assert.equal(params.getAttribute("data-video-params-trigger"), "true");
  assert.equal(params.getAttribute("data-video-audio-setting"), "on");
  assert.match(params.textContent ?? "", /On/);
});

test("parameter rows carry model-capability acceptance hooks", () => {
  renderControls({ settings: SEEDANCE_SETTINGS });
  const dialog = openParameters();
  const rows = [...dialog.querySelectorAll("[data-video-setting]")].map((row) =>
    row.getAttribute("data-video-setting"),
  );
  assert.deepEqual(rows, ["mode", "aspectRatio", "resolution", "duration", "audio"]);
});

test("audio switch renders for capable models only", () => {
  const { unmount } = renderControls();
  const defaultDialog = openParameters();
  assert.equal(defaultDialog.querySelector('[data-video-setting="audio"]'), null);
  assert.equal(
    screen.getByRole("button", { name: "Video settings" }).getAttribute("data-video-audio-setting"),
    null,
  );
  unmount();
  renderControls({ settings: SEEDANCE_SETTINGS });
  const dialog = openParameters();
  const audioRow = dialog.querySelector('[data-video-setting="audio"]') as HTMLElement;
  assert.ok(audioRow);
  assert.ok(dialog.querySelector('[data-video-audio-option="on"]'));
  assert.ok(dialog.querySelector('[data-video-audio-option="off"]'));
});

test("the two-button audio switch writes the boolean audio flag", () => {
  renderControls({ settings: SEEDANCE_SETTINGS });
  const dialog = openParameters();
  const group = dialog.querySelector('[role="group"][aria-label="Audio"]') as HTMLElement;
  const on = group.querySelector('[data-video-audio-option="on"]') as HTMLButtonElement;
  const off = group.querySelector('[data-video-audio-option="off"]') as HTMLButtonElement;
  assert.equal(on.getAttribute("aria-pressed"), "true");
  assert.equal(off.getAttribute("aria-pressed"), "false");
  fireEvent.click(off);
  assert.deepEqual(changes.at(-1), { ...SEEDANCE_SETTINGS, audio: false });
  fireEvent.click(on);
  assert.deepEqual(changes.at(-1), { ...SEEDANCE_SETTINGS, audio: true });
});

test("disabled video controls disable both audio options", () => {
  const view = renderControls({ settings: SEEDANCE_SETTINGS });
  openParameters();
  view.rerender(controlsElement({ settings: SEEDANCE_SETTINGS, disabled: true }));
  assert.equal((screen.getByRole("button", { name: "Off" }) as HTMLButtonElement).disabled, true);
  assert.equal((screen.getByRole("button", { name: "On" }) as HTMLButtonElement).disabled, true);
});
