import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createRailAddMenuHover } from "./rail-add-menu-hover";
import type { CreateMenu } from "./use-node-flow-editor";

function fixture(context: TestContext) {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const state: {
    menu: CreateMenu | null;
    restorable: CreateMenu | null;
    locked: boolean;
    closes: number;
    restores: number;
  } = {
    menu: { kind: "add", variant: "rail", point: { x: 76, y: 338 }, sourceIds: [] },
    restorable: null,
    locked: false,
    closes: 0,
    restores: 0,
  };
  const hover = createRailAddMenuHover({
    read: () => state,
    close: () => {
      state.closes += 1;
      state.menu = null;
    },
    restore: (menu) => {
      state.restores += 1;
      state.menu = menu;
    },
    onRestorableChange: (menu) => {
      state.restorable = menu;
    },
  });
  return { state, hover, tick: (duration: number) => context.mock.timers.tick(duration) };
}

test("leaving closes the same rail menu after exactly 100ms", (context) => {
  const { state, hover, tick } = fixture(context);
  hover.leave();
  tick(99);
  assert.equal(state.closes, 0);
  tick(1);
  assert.equal(state.closes, 1);
  assert.equal(state.menu, null);
});

test("reentering either hover surface cancels closing; a later leave starts a fresh delay", (context) => {
  const { state, hover, tick } = fixture(context);
  hover.leave();
  tick(75);
  hover.cancel();
  tick(1000);
  assert.equal(state.closes, 0);
  hover.leave();
  tick(50);
  hover.leave();
  tick(99);
  assert.equal(state.closes, 0);
  tick(1);
  assert.equal(state.closes, 1);
});

for (const replacement of [
  { kind: "add", variant: "canvas" },
  { kind: "pane" },
  { kind: "add", variant: "rail" },
] as const) {
  test(`pending close cannot dismiss a later ${replacement.kind}/${"variant" in replacement ? replacement.variant : "context"} menu`, (context) => {
    const { state, hover, tick } = fixture(context);
    hover.leave();
    const menu: CreateMenu = { ...replacement, point: { x: 900, y: 100 }, sourceIds: [] };
    state.menu = menu;
    tick(100);
    assert.equal(state.menu, menu);
    assert.equal(state.closes, 0);
  });
}

test("locking and cleanup prevent stale closes", (context) => {
  const { state, hover, tick } = fixture(context);
  hover.leave();
  state.locked = true;
  tick(100);
  assert.equal(state.closes, 0);
  hover.leave();
  state.locked = false;
  tick(100);
  assert.equal(state.closes, 0);
  hover.leave();
  hover.cancel();
  tick(100);
  assert.equal(state.closes, 0);
});

test("hover reentry during exit restores the same rail menu and consumes restoration", (context) => {
  const { state, hover, tick } = fixture(context);
  const menu = state.menu;
  hover.leave();
  tick(100);
  assert.equal(state.menu, null);
  assert.equal(state.restorable, menu);
  hover.enter();
  assert.equal(state.menu, menu);
  assert.equal(state.restores, 1);
  assert.equal(state.restorable, null);
});

test("explicit close also permits hover recovery until the exit completes", (context) => {
  const { state, hover } = fixture(context);
  const menu = state.menu;
  hover.close();
  assert.equal(state.menu, null);
  assert.equal(state.restorable, menu);
  hover.close();
  assert.equal(state.restorable, menu);
  hover.enter();
  assert.equal(state.menu, menu);
  assert.equal(state.restores, 1);
});

for (const reason of ["completed exit", "lock", "menu replacement"]) {
  test(`${reason} revokes hover restoration`, (context) => {
    const { state, hover, tick } = fixture(context);
    hover.leave();
    tick(100);
    if (reason === "completed exit") hover.completeExit(state.restorable);
    else {
      if (reason === "lock") state.locked = true;
      if (reason === "menu replacement")
        state.menu = { kind: "pane", point: { x: 900, y: 100 }, sourceIds: [] };
      hover.enter();
      assert.equal(state.restores, 0);
      hover.invalidate();
    }
    state.locked = false;
    state.menu = null;
    hover.enter();
    assert.equal(state.restorable, null);
    assert.equal(state.menu, null);
    assert.equal(state.restores, 0);
  });
}

test("an old animation completion cannot revoke a newer menu's restoration", (context) => {
  const { state, hover, tick } = fixture(context);
  const oldMenu = state.menu;
  hover.leave();
  tick(100);
  hover.enter();
  const menu: CreateMenu = {
    kind: "add",
    variant: "rail",
    point: { x: 76, y: 400 },
    sourceIds: [],
  };
  state.menu = menu;
  hover.leave();
  tick(100);
  hover.completeExit(oldMenu);
  assert.equal(state.restorable, menu);
  hover.enter();
  assert.equal(state.menu, menu);
});
