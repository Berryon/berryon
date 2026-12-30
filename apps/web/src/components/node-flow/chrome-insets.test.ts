import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import {
  getNodeFlowInsets,
  isNodeFlowChromeTight,
  NODE_FLOW_DOCK_MIN_WIDTH,
  type NodeFlowInsetsInput,
  nodeFlowInsetStyle,
} from "./chrome-insets";
import {
  INITIAL_NODE_FLOW_CHROME_STATE,
  NODE_FLOW_LEFT_PANELS,
  reduceNodeFlowChrome,
} from "./chrome-state";

const desktop: NodeFlowInsetsInput = {
  viewportWidth: 1440,
  agentOpen: true,
  agentWidth: 400,
  agentMaximized: false,
  agentSide: "left",
  left: null,
};

test("the Agent reserves its own side and a docked panel sits next to it", () => {
  assert.deepEqual(nodeFlowInsetStyle(getNodeFlowInsets({ ...desktop, left: "assets" })), {
    "--agent-dock-inset": "400px",
    "--agent-right-dock-inset": "0px",
    "--left-resource-inset": "360px",
    "--right-drawer-inset": "0px",
  });
  const comments = getNodeFlowInsets({ ...desktop, comments: true });
  assert.deepEqual([comments.drawer, comments.stage], [280, 760]);
  const right = getNodeFlowInsets({ ...desktop, agentSide: "right" });
  assert.deepEqual([right.agentLeft, right.agentRight, right.stage], [0, 400, 1040]);
  assert.equal(getNodeFlowInsets({ ...desktop, left: "search" }).resource, 0);
  assert.equal(getNodeFlowInsets({ ...desktop, agentOpen: false }).stage, 1440);
});

test("on a phone both panels are layers over a full-width canvas", () => {
  const phone = getNodeFlowInsets({
    ...desktop,
    viewportWidth: 390,
    left: "assets",
    comments: true,
  });
  assert.equal(phone.stage, 390);
  assert.equal(phone.agentLeft + phone.agentRight + phone.resource + phone.drawer, 0);
  assert.equal(phone.stacked, true);
});

test("the bottom bars share one row only where both fit", () => {
  const stage = (viewportWidth: number, left: NodeFlowInsetsInput["left"] = null) => {
    const { stacked, labelled } = getNodeFlowInsets({ ...desktop, viewportWidth, left });
    return { stacked, labelled };
  };
  assert.deepEqual(stage(1440), { stacked: false, labelled: true });
  assert.deepEqual(stage(1280), { stacked: false, labelled: false });
  assert.deepEqual(stage(1280, "assets"), { stacked: true, labelled: false });
});

test("the canvas between the docks stays usable in every reachable state", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 320, max: 2560 }),
      fc.integer({ min: 320, max: 720 }),
      fc.boolean(),
      fc.constantFrom("left" as const, "right" as const),
      fc.constantFrom(...NODE_FLOW_LEFT_PANELS),
      (viewportWidth, agentWidth, agentMaximized, agentSide, panel) => {
        const size = { viewportWidth, agentWidth, agentMaximized };
        let state = reduceNodeFlowChrome(INITIAL_NODE_FLOW_CHROME_STATE, {
          type: "set-tight",
          tight: isNodeFlowChromeTight(size),
        });
        state =
          panel === "playlist"
            ? reduceNodeFlowChrome(state, { type: "open-playlist", playlistId: "p" })
            : reduceNodeFlowChrome(state, { type: "open-left", panel });
        const { stage } = getNodeFlowInsets({
          ...size,
          agentSide,
          agentOpen: state.agentOpen,
          left: state.left,
        });
        if (state.left !== "search") assert.ok(stage >= Math.min(320, viewportWidth));
        if (viewportWidth < NODE_FLOW_DOCK_MIN_WIDTH) assert.equal(stage, viewportWidth);
      },
    ),
    { seed: 4471, numRuns: 400 },
  );
});
