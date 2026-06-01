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
  assert.match(source, /getVisibleAgentEvents/);
});

test("App mounts Agent Panel Lab only behind dev or test mode", () => {
  const source = readFileSync(resolve(import.meta.dirname, "../../App.tsx"), "utf8");

  assert.match(source, /AgentPanelLabPage/);
  assert.match(source, /\/dev\/agent-panel-lab/);
  assert.match(source, /import\.meta\.env\.DEV \|\| import\.meta\.env\.MODE === "test"/);
});
