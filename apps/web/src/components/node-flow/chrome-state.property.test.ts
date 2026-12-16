import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import {
  NODE_FLOW_CHROME_MIN_WIDTH,
  nodeFlowChromeRects,
  nodeFlowChromeRectsOverlap,
} from "./chrome-layout";
import {
  INITIAL_NODE_FLOW_CHROME_STATE,
  NODE_FLOW_FILM_TABS,
  NODE_FLOW_LEFT_PANELS,
  type NodeFlowChromeEvent,
  type NodeFlowChromeState,
  type NodeFlowRailPanel,
  reduceNodeFlowChrome,
} from "./chrome-state";

const railPanels = NODE_FLOW_LEFT_PANELS.filter(
  (panel): panel is NodeFlowRailPanel => panel !== "playlist",
);

const eventArb: fc.Arbitrary<NodeFlowChromeEvent> = fc.oneof(
  fc.constantFrom(...railPanels).map((panel) => ({ type: "toggle-left", panel }) as const),
  fc.constantFrom(...railPanels).map((panel) => ({ type: "open-left", panel }) as const),
  fc.constantFrom("p1", "p2").map((playlistId) => ({ type: "open-playlist", playlistId }) as const),
  fc
    .option(fc.constantFrom(...NODE_FLOW_LEFT_PANELS), { nil: undefined })
    .map((panel) => ({ type: "close-left", panel }) as const),
  fc.constant({ type: "toggle-film" } as const),
  fc
    .option(fc.constantFrom(...NODE_FLOW_FILM_TABS), { nil: undefined })
    .map((tab) => ({ type: "open-film", tab }) as const),
  fc.constant({ type: "close-film" } as const),
  fc.constantFrom(...NODE_FLOW_FILM_TABS).map((tab) => ({ type: "select-tab", tab }) as const),
  fc
    .constantFrom("tasks", "shortcuts")
    .map((popover) => ({ type: "toggle-popover", popover }) as const),
  fc.constant({ type: "close-popover" } as const),
  fc.constant({ type: "toggle-agent" } as const),
  fc.constant({ type: "close-agent" } as const),
  fc.boolean().map((disabled) => ({ type: "set-disabled", disabled }) as const),
);

function openSurfaces(state: NodeFlowChromeState) {
  return new Set([
    ...(state.left !== null ? ["left"] : []),
    ...(state.filmOpen ? ["film"] : []),
    ...(state.popover !== null ? ["popover"] : []),
    ...(state.agentOpen ? ["agent"] : []),
  ]);
}

function assertInvariants(state: NodeFlowChromeState) {
  // One left panel and one drawer tab: both are single values drawn from their closed sets.
  assert.ok(state.left === null || NODE_FLOW_LEFT_PANELS.includes(state.left));
  assert.ok(NODE_FLOW_FILM_TABS.includes(state.filmTab));
  // The legacy playlist editor joins the left dock instead of covering it.
  assert.equal(state.left === "playlist", state.playlistId !== null);
  // The left dock and the agent drawer never share the canvas.
  assert.ok(!(state.left !== null && state.agentOpen));
  // A locked or picking canvas keeps the dock, the agent and the tasks popover closed.
  if (state.disabled) {
    assert.equal(state.left, null);
    assert.equal(state.agentOpen, false);
    assert.notEqual(state.popover, "tasks");
  }
}

test("no event sequence reaches two left panels, two tabs or an overlapping pair", () => {
  fc.assert(
    fc.property(fc.array(eventArb, { maxLength: 60 }), (events) => {
      let state = INITIAL_NODE_FLOW_CHROME_STATE;
      assertInvariants(state);
      for (const event of events) {
        state = reduceNodeFlowChrome(state, event);
        assertInvariants(state);
      }
    }),
    { seed: 1517, numRuns: 400 },
  );
});

// Escape inside a surface dispatches that surface's close event.
const escapeEvents = [
  { surface: "left", event: { type: "close-left" } },
  { surface: "film", event: { type: "close-film" } },
  { surface: "popover", event: { type: "close-popover" } },
  { surface: "agent", event: { type: "close-agent" } },
] as const satisfies readonly { surface: string; event: NodeFlowChromeEvent }[];

test("Escape in one surface closes it and leaves every other surface as it was", () => {
  fc.assert(
    fc.property(
      fc.array(eventArb, { maxLength: 40 }),
      fc.constantFrom(...escapeEvents),
      (events, { surface, event }) => {
        const state = events.reduce(reduceNodeFlowChrome, INITIAL_NODE_FLOW_CHROME_STATE);
        const before = openSurfaces(state);
        const after = openSurfaces(reduceNodeFlowChrome(state, event));
        assert.ok(!after.has(surface));
        before.delete(surface);
        assert.deepEqual(after, before);
      },
    ),
    { seed: 2203, numRuns: 400 },
  );
});

test("closing the drawer keeps its tab for the next opening", () => {
  let state = reduceNodeFlowChrome(INITIAL_NODE_FLOW_CHROME_STATE, {
    type: "open-film",
    tab: "storyboard",
  });
  state = reduceNodeFlowChrome(state, { type: "open-left", panel: "history" });
  state = reduceNodeFlowChrome(state, { type: "close-film" });
  assert.equal(state.left, "history");
  assert.equal(state.filmOpen, false);
  state = reduceNodeFlowChrome(state, { type: "toggle-film" });
  assert.equal(state.filmTab, "storyboard");
});

test("a locked canvas closes the dock and refuses to reopen it until unlocked", () => {
  let state = reduceNodeFlowChrome(INITIAL_NODE_FLOW_CHROME_STATE, {
    type: "open-left",
    panel: "assets",
  });
  state = reduceNodeFlowChrome(state, { type: "set-disabled", disabled: true });
  assert.equal(state.left, null);
  assert.equal(reduceNodeFlowChrome(state, { type: "toggle-left", panel: "search" }), state);
  state = reduceNodeFlowChrome(state, { type: "set-disabled", disabled: false });
  assert.equal(
    reduceNodeFlowChrome(state, { type: "toggle-left", panel: "search" }).left,
    "search",
  );
});

test("opening the playlist editor replaces the open left panel and closing it clears the id", () => {
  let state = reduceNodeFlowChrome(INITIAL_NODE_FLOW_CHROME_STATE, {
    type: "open-left",
    panel: "assets",
  });
  state = reduceNodeFlowChrome(state, { type: "open-playlist", playlistId: "p1" });
  assert.equal(state.left, "playlist");
  assert.equal(state.playlistId, "p1");
  state = reduceNodeFlowChrome(state, { type: "close-left", panel: "assets" });
  assert.equal(state.left, "playlist", "closing another panel leaves the editor open");
  state = reduceNodeFlowChrome(state, { type: "toggle-left", panel: "search" });
  assert.equal(state.left, "search");
  assert.equal(state.playlistId, null);
});

test("every reachable state lays out without overlapping docked surfaces", () => {
  fc.assert(
    fc.property(
      fc.array(eventArb, { maxLength: 30 }),
      fc.integer({ min: NODE_FLOW_CHROME_MIN_WIDTH, max: 2560 }),
      fc.integer({ min: 640, max: 1600 }),
      fc.boolean(),
      fc.boolean(),
      (events, width, height, minimap, pins) => {
        const state = events.reduce(reduceNodeFlowChrome, INITIAL_NODE_FLOW_CHROME_STATE);
        const rects = nodeFlowChromeRects({
          width,
          height,
          filmOpen: state.filmOpen,
          minimap,
          // Include the anchored add menu in the worst-case left column footprint.
          leftPanel: state.left !== null,
          tasks: state.popover === "tasks",
          agent: state.agentOpen,
          pins,
        });
        const entries = Object.entries(rects);
        for (const [name, rect] of entries) {
          assert.ok(rect.left >= 0 && rect.right <= width, `${name} fits horizontally`);
          assert.ok(rect.top >= 0 && rect.bottom <= height, `${name} fits vertically`);
          assert.ok(rect.bottom - rect.top > 0, `${name} has height`);
        }
        for (let i = 0; i < entries.length; i += 1)
          for (let j = i + 1; j < entries.length; j += 1) {
            const [a, ra] = entries[i]!;
            const [b, rb] = entries[j]!;
            assert.ok(
              !nodeFlowChromeRectsOverlap(ra, rb),
              `${a} overlaps ${b} at ${width}×${height}`,
            );
          }
        if (state.left !== null && rects.leftPanel)
          assert.ok(rects.leftPanel.bottom - rects.leftPanel.top >= 200, "left panel stays usable");
      },
    ),
    { seed: 9071, numRuns: 500 },
  );
});

test("the minimap only gives way to an open drawer on short windows", () => {
  const rects = (height: number, filmOpen: boolean) =>
    nodeFlowChromeRects({
      width: 1280,
      height,
      filmOpen,
      minimap: true,
      leftPanel: true,
      tasks: false,
      agent: false,
      pins: false,
    });
  assert.ok(rects(640, false).minimap, "collapsed film keeps the minimap");
  assert.ok(rects(900, true).minimap, "a laptop-height window keeps the minimap with the drawer");
  assert.equal(
    rects(660, true).minimap,
    undefined,
    "a short window drops it while the drawer is open",
  );
});
