import assert from "node:assert/strict";
import test from "node:test";
import {
  AGENT_PANEL_DEFAULT_WIDTH,
  AGENT_PANEL_MAXIMIZED_MAX_WIDTH,
  clampAgentPanelWidth,
  getAgentPanelInset,
  persistAgentPanelSide,
  readPersistedAgentPanelSide,
} from "./agent-panel-layout";
import { useAgentStore } from "./use-agent-store";

test("agent panel layout constants and clamp behavior", () => {
  assert.equal(AGENT_PANEL_MAXIMIZED_MAX_WIDTH, 960);
  assert.equal(clampAgentPanelWidth(AGENT_PANEL_DEFAULT_WIDTH, 1440), AGENT_PANEL_DEFAULT_WIDTH);
  assert.equal(clampAgentPanelWidth(100, 1440), 320);
  assert.equal(getAgentPanelInset(false, 400, 1440), 0);
  assert.equal(getAgentPanelInset(true, 400, 1440), 400);
});

test("readPersistedAgentPanelSide defaults to left and toggleAgentPanelSide switches left/right", () => {
  const originalWindow = globalThis.window;
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      innerWidth: 1440,
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
      },
    },
  });

  try {
    assert.equal(readPersistedAgentPanelSide(), "left");
    persistAgentPanelSide("right");
    assert.equal(readPersistedAgentPanelSide(), "right");

    useAgentStore.setState({ agentPanelSide: "left", isMaximized: false });
    useAgentStore.getState().toggleAgentPanelSide();
    assert.equal(useAgentStore.getState().agentPanelSide, "right");
    assert.equal(readPersistedAgentPanelSide(), "right");

    useAgentStore.getState().toggleMaximized();
    assert.equal(useAgentStore.getState().isMaximized, true);
    useAgentStore.getState().setMaximized(false);
    assert.equal(useAgentStore.getState().isMaximized, false);
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: originalWindow,
      });
    }
  }
});
