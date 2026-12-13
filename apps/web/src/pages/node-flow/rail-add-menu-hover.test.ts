import assert from "node:assert/strict";
import test from "node:test";
import { createRailAddMenuHover } from "./rail-add-menu-hover.ts";
import type { CreateMenu } from "./use-node-flow-editor.ts";

test("the first click pins the hover preview and a second click dismisses it", async () => {
  const point = { x: 40, y: 120 };
  const preview: CreateMenu = { point, sourceIds: [], kind: "add", variant: "rail" };
  let menu: CreateMenu | null = preview;
  const hover = createRailAddMenuHover({
    read: () => ({ menu, locked: false }),
    close: () => {
      menu = null;
    },
    restore: (next) => {
      menu = next;
    },
    onRestorableChange: () => {},
  });
  hover.toggle(point);
  hover.leave();
  await new Promise((resolve) => setTimeout(resolve, 130));
  assert.equal(menu, preview);
  hover.toggle(point);
  hover.enter();
  assert.equal(menu, null);
  hover.toggle(point);
  assert.deepEqual(menu, preview);
  hover.toggle(point);
  assert.equal(menu, null);
});
