import assert from "node:assert/strict";
import test from "node:test";
import { useAgentStore } from "./use-agent-store";

test("useAgentStore preserves the composer mode on each message", () => {
  useAgentStore.setState({ chatHistory: [] });
  useAgentStore.getState().addMessage("user", "Inspect the canvas");
  useAgentStore.getState().addMessage("user", "Generate an image", "image");
  useAgentStore.getState().addMessage("assistant", "", "video");

  assert.deepEqual(
    useAgentStore.getState().chatHistory.map((message) => message.mode),
    ["agent", "image", "video"],
  );
});
