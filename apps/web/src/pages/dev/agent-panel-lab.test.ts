import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { matchRoutes } from "react-router";
import { appRoutes } from "../../lib/app-route-config";

test("Agent Panel Lab reuses shared fixtures and production render components", () => {
  const source = readFileSync(resolve(import.meta.dirname, "agent-panel-lab.tsx"), "utf8");

  assert.match(source, /agentDisplayMessageFixtures/);
  assert.match(source, /agentDisplayEventFixtures/);
  assert.match(source, /MessageBubble/);
  assert.match(source, /AgentEventCards/);
  assert.match(source, /AgentThinkingIndicator/);
  assert.match(source, /AgentProcessTrace/);
  assert.match(source, /getVisibleAgentEvents/);
});

test("Agent Panel Lab keeps the core display eval scenarios visible", () => {
  const source = readFileSync(resolve(import.meta.dirname, "agent-panel-lab.tsx"), "utf8");

  for (const label of [
    "Empty state",
    "Agent thinking",
    "Normal chat",
    "Execution trace",
    "Image queued",
    "Image running",
    "Image succeeded",
    "Mixed mode ownership",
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
  assert.equal(
    matchRoutes(appRoutes(true), "/dev/agent-panel-lab")?.at(-1)?.route.id,
    "agentPanelLab",
  );
  assert.equal(matchRoutes(appRoutes(), "/dev/agent-panel-lab")?.at(-1)?.route.id, "notFound");
  assert.match(source, /const routes = appRoutes\(areDevLabsEnabled\)/);
  assert.match(source, /import\.meta\.env\.DEV \|\| import\.meta\.env\.MODE === "test"/);
});
