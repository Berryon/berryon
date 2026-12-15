import assert from "node:assert/strict";
import test from "node:test";
import { INITIAL_NODE_FLOW_CHROME_STATE, reduceNodeFlowChrome } from "./chrome-state";
import { FLOW_AGENT_ENABLED, PLAYLIST_CREATION_ENABLED } from "./feature-flags";

test("hidden creation and agent entries leave the saved playlist editor accessible", () => {
  assert.equal(FLOW_AGENT_ENABLED, false);
  assert.equal(PLAYLIST_CREATION_ENABLED, false);
  const state = reduceNodeFlowChrome(INITIAL_NODE_FLOW_CHROME_STATE, {
    type: "open-playlist",
    playlistId: "existing",
  });
  assert.equal(state.playlistId, "existing");
  assert.equal(state.left, "playlist");
});
