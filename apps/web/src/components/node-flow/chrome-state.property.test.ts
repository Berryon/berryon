import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import {
  INITIAL_NODE_FLOW_CHROME_STATE,
  isNodeFlowDockedPanel,
  NODE_FLOW_LEFT_PANELS,
  type NodeFlowChromeEvent,
  type NodeFlowChromeState,
  reduceNodeFlowChrome,
} from "./chrome-state";

const start = INITIAL_NODE_FLOW_CHROME_STATE;

const eventArb: fc.Arbitrary<NodeFlowChromeEvent> = fc.oneof(
  fc
    .constantFrom("assets" as const, "search" as const)
    .map((panel) => ({ type: "toggle-left", panel }) as const),
  fc
    .constantFrom("assets" as const, "search" as const)
    .map((panel) => ({ type: "open-left", panel }) as const),
  fc.constantFrom("p1", "p2").map((playlistId) => ({ type: "open-playlist", playlistId }) as const),
  fc
    .option(fc.constantFrom(...NODE_FLOW_LEFT_PANELS), { nil: undefined })
    .map((panel) => ({ type: "close-left", panel }) as const),
  fc
    .constantFrom("tasks" as const, "shortcuts" as const)
    .map((popover) => ({ type: "toggle-popover", popover }) as const),
  fc.constantFrom(
    { type: "close-popover" } as const,
    { type: "toggle-agent" } as const,
    { type: "open-agent" } as const,
    { type: "close-agent" } as const,
    { type: "toggle-comments" } as const,
    { type: "open-comments" } as const,
    { type: "close-comments" } as const,
    { type: "open-film" } as const,
    { type: "close-film" } as const,
  ),
  fc.boolean().map((tight) => ({ type: "set-tight", tight }) as const),
  fc.boolean().map((disabled) => ({ type: "set-disabled", disabled }) as const),
);

function assertInvariants(state: NodeFlowChromeState) {
  assert.equal(state.left === "playlist", state.playlistId !== null);
  if (state.tight) assert.ok(!(state.agentOpen && isNodeFlowDockedPanel(state.left)));
  if (state.commentsOpen) {
    assert.equal(state.filmOpen, false);
    assert.equal(isNodeFlowDockedPanel(state.left), false);
    if (state.tight) assert.equal(state.agentOpen, false);
  }
  if (state.disabled) {
    assert.equal(state.left, null);
    assert.equal(state.filmOpen, false);
    assert.notEqual(state.popover, "tasks");
  }
}

test("no event sequence reaches an impossible or overlapping combination", () => {
  fc.assert(
    fc.property(fc.array(eventArb, { maxLength: 60 }), (events) => {
      let state = start;
      assertInvariants(state);
      for (const event of events) {
        state = reduceNodeFlowChrome(state, event);
        assertInvariants(state);
      }
    }),
    { seed: 1517, numRuns: 400 },
  );
});

test("the Agent stays open beside Assets, and swaps with it when space is tight", () => {
  const wide = reduceNodeFlowChrome(start, { type: "open-left", panel: "assets" });
  assert.deepEqual([wide.agentOpen, wide.left], [true, "assets"]);
  const narrowed = reduceNodeFlowChrome(wide, { type: "set-tight", tight: true });
  assert.deepEqual([narrowed.agentOpen, narrowed.left], [true, null]);
  const assets = reduceNodeFlowChrome(narrowed, { type: "toggle-left", panel: "assets" });
  assert.deepEqual([assets.agentOpen, assets.left], [false, "assets"]);
  const agent = reduceNodeFlowChrome(assets, { type: "toggle-agent" });
  assert.deepEqual([agent.agentOpen, agent.left], [true, null]);
});

test("locking the canvas or picking a reference never moves the Agent", () => {
  for (const agentOpen of [true, false]) {
    const locked = reduceNodeFlowChrome(
      { ...start, agentOpen },
      { type: "set-disabled", disabled: true },
    );
    assert.equal(locked.agentOpen, agentOpen);
    assert.equal(reduceNodeFlowChrome(locked, { type: "toggle-left", panel: "assets" }), locked);
    assert.equal(reduceNodeFlowChrome(locked, { type: "open-film" }), locked);
  }
});

test("a saved playlist opens its editor and closing another panel leaves it open", () => {
  let state = reduceNodeFlowChrome(start, { type: "open-left", panel: "assets" });
  state = reduceNodeFlowChrome(state, { type: "open-playlist", playlistId: "saved" });
  assert.deepEqual([state.left, state.playlistId], ["playlist", "saved"]);
  state = reduceNodeFlowChrome(state, { type: "close-left", panel: "assets" });
  assert.equal(state.left, "playlist");
  state = reduceNodeFlowChrome(state, { type: "toggle-left", panel: "search" });
  assert.deepEqual([state.left, state.playlistId], ["search", null]);
});

test("Comments sit beside the Agent, replace Assets, and give way to the Agent when space is tight", () => {
  const assets = reduceNodeFlowChrome(start, { type: "open-left", panel: "assets" });
  const wide = reduceNodeFlowChrome(assets, { type: "toggle-comments" });
  assert.deepEqual([wide.agentOpen, wide.left, wide.commentsOpen], [true, null, true]);
  const back = reduceNodeFlowChrome(wide, { type: "open-left", panel: "assets" });
  assert.deepEqual([back.left, back.commentsOpen], ["assets", false]);
  const tight = reduceNodeFlowChrome(
    { ...start, tight: true, agentOpen: true },
    { type: "open-comments" },
  );
  assert.deepEqual([tight.agentOpen, tight.commentsOpen], [false, true]);
  const agent = reduceNodeFlowChrome(tight, { type: "open-agent" });
  assert.deepEqual([agent.agentOpen, agent.commentsOpen], [true, false]);
});

test("a locked canvas keeps its comments readable", () => {
  const open = reduceNodeFlowChrome(start, { type: "open-comments" });
  const locked = reduceNodeFlowChrome(open, { type: "set-disabled", disabled: true });
  assert.equal(locked.commentsOpen, true);
});
