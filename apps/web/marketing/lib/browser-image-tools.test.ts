import assert from "node:assert/strict";
import test from "node:test";
import { calculateSpriteSheetLayout } from "./browser-image-tools";

test("calculates a padded sprite grid for mixed frame sizes", () => {
  const plan = calculateSpriteSheetLayout(
    [
      { width: 16, height: 20 },
      { width: 20, height: 16 },
      { width: 12, height: 12 },
    ],
    { columns: 2, layout: "grid", padding: 2 },
  );

  assert.deepEqual(
    {
      cell: [plan.cellWidth, plan.cellHeight],
      grid: [plan.columns, plan.rows],
      size: [plan.width, plan.height],
      frames: plan.frames,
    },
    {
      cell: [20, 20],
      grid: [2, 2],
      size: [42, 42],
      frames: [
        { x: 2, y: 0, width: 16, height: 20 },
        { x: 22, y: 2, width: 20, height: 16 },
        { x: 4, y: 26, width: 12, height: 12 },
      ],
    },
  );
});
