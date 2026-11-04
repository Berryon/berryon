import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createHelpMenuState, type HelpMenuState } from "./help-menu-state";

function fixture(context: TestContext) {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let state: HelpMenuState = { open: false, highlighted: "updates" };
  const changes: HelpMenuState[] = [];
  const menu = createHelpMenuState((next) => {
    state = next;
    changes.push(next);
  }, 150);
  return { menu, read: () => state, changes, tick: (ms: number) => context.mock.timers.tick(ms) };
}

test("hover opens immediately; crossing the gap cancels the shared close timer", (context) => {
  const h = fixture(context);
  h.menu.enter();
  assert.equal(h.read().open, true);
  h.menu.highlight("feedback");
  h.menu.leave();
  h.tick(149);
  assert.equal(h.read().open, true);
  h.menu.enter();
  h.tick(1000);
  assert.deepEqual(h.read(), { open: true, highlighted: "feedback" });
  h.menu.leave();
  h.tick(150);
  assert.equal(h.read().open, false);
});

test("a new leave replaces the pending close and disposal revokes it", (context) => {
  const h = fixture(context);
  h.menu.enter();
  h.menu.leave();
  h.tick(100);
  h.menu.leave();
  h.tick(149);
  assert.equal(h.read().open, true);
  h.menu.dispose();
  h.tick(1000);
  assert.equal(h.read().open, true);
  h.menu.enter();
  assert.equal(h.changes.length, 1);
});

test("highlight survives row leave and exit reentry; a completed close resets to updates", (context) => {
  const h = fixture(context);
  h.menu.enter();
  h.menu.highlight("shortcuts");
  h.menu.setOpen(false);
  h.menu.enter();
  assert.deepEqual(h.read(), { open: true, highlighted: "shortcuts" });
  h.menu.completeExit();
  h.menu.setOpen(false);
  h.menu.completeExit();
  h.menu.enter();
  assert.deepEqual(h.read(), { open: true, highlighted: "updates" });
});

test("explicit click or keyboard close cancels an older leave before reopening", (context) => {
  const h = fixture(context);
  h.menu.enter();
  h.menu.leave();
  h.menu.setOpen(false);
  h.menu.completeExit();
  h.menu.setOpen(true);
  h.tick(1000);
  assert.equal(h.read().open, true);
});
