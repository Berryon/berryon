import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("Agent Panel Lab reuses shared fixtures and production render components", () => {
  const source = readFileSync(resolve(import.meta.dirname, "agent-panel-lab.tsx"), "utf8");

  assert.match(source, /agentDisplayMessageFixtures/);
  assert.match(source, /agentDisplayEventFixtures/);
  assert.match(source, /MessageBubble/);
  assert.match(source, /AgentEventCards/);
  assert.match(source, /AgentThinkingIndicator/);
  assert.match(source, /getVisibleAgentEvents/);
});

test("Agent Panel Lab excludes confirmation flow from the current eval set", () => {
  const source = readFileSync(resolve(import.meta.dirname, "agent-panel-lab.tsx"), "utf8");

  assert.doesNotMatch(source, /id: "confirmation"/);
  assert.doesNotMatch(source, /label: "Confirmation"/);
  assert.doesNotMatch(source, /confirmationRequest/);
});

test("Agent Panel Lab keeps the core display eval scenarios visible", () => {
  const source = readFileSync(resolve(import.meta.dirname, "agent-panel-lab.tsx"), "utf8");

  for (const label of [
    "Empty state",
    "Agent thinking",
    "Normal chat",
    "Image queued",
    "Image running",
    "Image succeeded",
    "Image batch succeeded",
    "Generation failed",
    "Submit error",
    "Grouped canvas events",
  ]) {
    assert.match(source, new RegExp(`label: "${label}"`));
  }
});

test("Agent Panel Lab supports direct scenario URLs for browser evals", () => {
  const source = readFileSync(resolve(import.meta.dirname, "agent-panel-lab.tsx"), "utf8");

  assert.match(source, /new URLSearchParams\(window\.location\.search\)/);
  assert.match(source, /get\("scenario"\)/);
  assert.match(source, /scenario\.id === requestedScenarioId/);
});

test("App mounts Agent Panel Lab only behind dev or test mode", () => {
  const source = readFileSync(resolve(import.meta.dirname, "../../App.tsx"), "utf8");

  assert.match(source, /AgentPanelLabPage/);
  assert.match(source, /\/dev\/agent-panel-lab/);
  assert.match(source, /import\.meta\.env\.DEV \|\| import\.meta\.env\.MODE === "test"/);
});
