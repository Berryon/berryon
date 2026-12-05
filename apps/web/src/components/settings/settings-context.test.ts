import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const settingsContextSource = readFileSync(
  resolve(import.meta.dirname, "./settings-context.tsx"),
  "utf8",
);
const canvasProjectMenuSource = readFileSync(
  resolve(import.meta.dirname, "../canvas/canvas-project-menu.tsx"),
  "utf8",
);
const settingsModalSource = readFileSync(
  resolve(import.meta.dirname, "./settings-modal.tsx"),
  "utf8",
);
const rechargeDialogSource = readFileSync(
  resolve(import.meta.dirname, "../common/recharge-dialog.tsx"),
  "utf8",
);
const subscriptionDialogSource = readFileSync(
  resolve(import.meta.dirname, "../common/subscription-dialog.tsx"),
  "utf8",
);

function readDialogZIndex(source: string): number {
  const match = source.match(/style=\{\{ zIndex: (\d+) \}\}/);
  assert.ok(match, "dialog must declare an inline z-index");
  return Number(match[1]);
}

test("canvas credits badge opens the billing settings tab", () => {
  // The canvas top bar was folded into the project menu on 2026-11-27; the credits badge and its
  // billing entry point moved with it.
  assert.match(canvasProjectMenuSource, /import \{ openSettingsModal \}/);
  assert.match(canvasProjectMenuSource, /onClick=\{\(\) => openSettingsModal\("billing"\)\}/);
  assert.match(canvasProjectMenuSource, /topBar\.openBilling/);
  assert.doesNotMatch(canvasProjectMenuSource, /openRechargeDialog/);
  assert.doesNotMatch(canvasProjectMenuSource, /openSubscriptionDialog/);
  assert.doesNotMatch(canvasProjectMenuSource, /useSettingsModal/);
});

test("settings context error points portal and tldraw callers to the bridge", () => {
  assert.match(settingsContextSource, /tldraw injected components or portals/);
  assert.match(settingsContextSource, /openSettingsModal\(\) bridge/);
});

test("settings bridge documents why it exists", () => {
  assert.match(settingsContextSource, /Bridge for tldraw injected components and portals/);
});

test("settings context consumes account and billing tab return URLs", () => {
  assert.match(settingsContextSource, /const tab = params.get\("tab"\)/);
  assert.match(settingsContextSource, /tab !== "billing" && tab !== "account"/);
  assert.match(settingsContextSource, /openSettingsModal\(tab\)/);
  assert.match(settingsContextSource, /params\.delete\("tab"\)/);
});

test("settings modal stays above canvas-owned panels and below purchase dialogs", () => {
  const settingsZIndex = readDialogZIndex(settingsModalSource);

  assert.ok(settingsZIndex > 500);
  assert.ok(settingsZIndex < readDialogZIndex(rechargeDialogSource));
  assert.ok(settingsZIndex < readDialogZIndex(subscriptionDialogSource));
});

test("BYOK settings tab is gated behind self-host mode", () => {
  assert.match(settingsModalSource, /selfHostMode = env\.VITE_SELF_HOST_MODE/);
  assert.match(settingsModalSource, /\.\.\.\(selfHostMode \? \[\{ id: "byok"/);
  assert.match(settingsModalSource, /selfHostMode && effectiveTab === "byok"/);
  assert.match(
    settingsContextSource,
    /tab === "byok" && !env\.VITE_SELF_HOST_MODE \? "account" : tab/,
  );
});
