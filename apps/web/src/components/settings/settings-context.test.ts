import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const settingsContextSource = readFileSync(
  resolve(import.meta.dirname, "./settings-context.tsx"),
  "utf8",
);
const canvasTopBarSource = readFileSync(
  resolve(import.meta.dirname, "../canvas/canvas-top-bar.tsx"),
  "utf8",
);
const settingsModalSource = readFileSync(
  resolve(import.meta.dirname, "./settings-modal.tsx"),
  "utf8",
);

test("canvas top bar opens the billing settings tab from the credits badge", () => {
  assert.match(canvasTopBarSource, /import \{ openSettingsModal \}/);
  assert.match(canvasTopBarSource, /onClick=\{\(\) => openSettingsModal\("billing"\)\}/);
  assert.match(canvasTopBarSource, /topBar\.openBilling/);
  assert.doesNotMatch(canvasTopBarSource, /openRechargeDialog/);
  assert.doesNotMatch(canvasTopBarSource, /openSubscriptionDialog/);
  assert.doesNotMatch(canvasTopBarSource, /useSettingsModal/);
});

test("settings context error points portal and tldraw callers to the bridge", () => {
  assert.match(settingsContextSource, /tldraw injected components or portals/);
  assert.match(settingsContextSource, /openSettingsModal\(\) bridge/);
});

test("settings bridge documents why it exists", () => {
  assert.match(settingsContextSource, /Bridge for tldraw injected components and portals/);
});

test("settings context consumes billing tab return URLs", () => {
  assert.match(settingsContextSource, /params\.get\("tab"\) !== "billing"/);
  assert.match(settingsContextSource, /openSettingsModal\("billing"\)/);
  assert.match(settingsContextSource, /params\.delete\("tab"\)/);
});

test("settings modal stays above canvas-owned panels", () => {
  assert.match(settingsModalSource, /style=\{\{ zIndex: 600 \}\}/);
});
