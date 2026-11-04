import assert from "node:assert/strict";
import test from "node:test";
import {
  NODE_FLOW_IMAGE_GRID_GAP,
  NODE_FLOW_IMAGE_GRID_SIZES,
  type NodeFlowImageGridPlan,
  type NodeFlowImageGridSize,
  type NodeFlowImageGridTile,
  planNodeFlowImageGridLayout,
  planNodeFlowImageGridTiles,
} from "./node-flow-image-grid.ts";

function plan(width: number, height: number, grid: NodeFlowImageGridSize): NodeFlowImageGridPlan {
  return planNodeFlowImageGridTiles({ width, height }, grid);
}

function tilesInRow(tiles: readonly NodeFlowImageGridTile[], row: number): NodeFlowImageGridTile[] {
  return tiles.filter((tile) => tile.row === row);
}

function tilesInColumn(
  tiles: readonly NodeFlowImageGridTile[],
  column: number,
): NodeFlowImageGridTile[] {
  return tiles.filter((tile) => tile.column === column);
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** Full-cover contract shared by every accepted source size. */
function assertTilesCoverSourceExactly(
  planResult: NodeFlowImageGridPlan,
  width: number,
  height: number,
): void {
  const { columns, grid, tiles } = planResult;
  assert.equal(columns, grid);
  assert.equal(planResult.rows, grid);
  assert.equal(planResult.count, grid * grid);
  assert.equal(tiles.length, grid * grid);

  for (const tile of tiles) {
    assert.ok(Number.isInteger(tile.sourceX), "sourceX is an integer pixel");
    assert.ok(Number.isInteger(tile.sourceY), "sourceY is an integer pixel");
    assert.ok(tile.sourceWidth >= 1, "tile is at least one pixel wide");
    assert.ok(tile.sourceHeight >= 1, "tile is at least one pixel tall");
  }

  for (let row = 0; row < grid; row += 1) {
    const rowTiles = tilesInRow(tiles, row);
    assert.equal(rowTiles.length, grid);
    assert.equal(sum(rowTiles.map((tile) => tile.sourceWidth)), width);
  }
  for (let column = 0; column < grid; column += 1) {
    const columnTiles = tilesInColumn(tiles, column);
    assert.equal(columnTiles.length, grid);
    assert.equal(sum(columnTiles.map((tile) => tile.sourceHeight)), height);
  }

  // Seamless integer partition: each row/column starts where the previous one ended.
  for (let row = 0; row < grid; row += 1) {
    const rowTiles = tilesInRow(tiles, row);
    let expectedX = 0;
    for (const tile of rowTiles) {
      assert.equal(tile.sourceX, expectedX);
      expectedX = tile.sourceX + tile.sourceWidth;
    }
    assert.equal(expectedX, width);
  }
  for (let column = 0; column < grid; column += 1) {
    const columnTiles = tilesInColumn(tiles, column);
    let expectedY = 0;
    for (const tile of columnTiles) {
      assert.equal(tile.sourceY, expectedY);
      expectedY = tile.sourceY + tile.sourceHeight;
    }
    assert.equal(expectedY, height);
  }

  const coveredArea = sum(tiles.map((tile) => tile.sourceWidth * tile.sourceHeight));
  assert.equal(coveredArea, width * height);
}

test("frozen grid sizes and default gap", () => {
  assert.deepEqual([...NODE_FLOW_IMAGE_GRID_SIZES], [2, 3, 4]);
  assert.equal(NODE_FLOW_IMAGE_GRID_GAP, 20);
});

test("2×2, 3×3 and 4×4 plans tile the source completely with row-major order", () => {
  for (const grid of NODE_FLOW_IMAGE_GRID_SIZES) {
    // Dimensions are divisible by 2, 3 and 4 so equal tiles are expected here.
    const planResult = plan(960, 720, grid);
    assert.equal(planResult.grid, grid);
    assertTilesCoverSourceExactly(planResult, 960, 720);

    planResult.tiles.forEach((tile, index) => {
      assert.equal(tile.row, Math.floor(index / grid));
      assert.equal(tile.column, index % grid);
    });

    // Cells are laid out left to right, top to bottom.
    assert.deepEqual(planResult.tiles[0], {
      column: 0,
      row: 0,
      sourceX: 0,
      sourceY: 0,
      sourceWidth: 960 / grid,
      sourceHeight: 720 / grid,
    });
    const last = planResult.tiles[planResult.tiles.length - 1];
    assert.equal(last.column, grid - 1);
    assert.equal(last.row, grid - 1);
    assert.equal(last.sourceX + last.sourceWidth, 960);
    assert.equal(last.sourceY + last.sourceHeight, 720);
  }
});

test("integer slicing is exact for the 3×3 900×900 reference grid", () => {
  const tiles = plan(900, 900, 3).tiles;
  assert.deepEqual(tiles[0], {
    column: 0,
    row: 0,
    sourceX: 0,
    sourceY: 0,
    sourceWidth: 300,
    sourceHeight: 300,
  });
  assert.deepEqual(tiles[1], {
    column: 1,
    row: 0,
    sourceX: 300,
    sourceY: 0,
    sourceWidth: 300,
    sourceHeight: 300,
  });
  assert.deepEqual(tiles[3], {
    column: 0,
    row: 1,
    sourceX: 0,
    sourceY: 300,
    sourceWidth: 300,
    sourceHeight: 300,
  });
  assert.deepEqual(tiles[8], {
    column: 2,
    row: 2,
    sourceX: 600,
    sourceY: 600,
    sourceWidth: 300,
    sourceHeight: 300,
  });
});

test("odd dimensions keep integer pixels, exact coverage and absorbed rounding", () => {
  const planResult = plan(1001, 667, 3);
  assertTilesCoverSourceExactly(planResult, 1001, 667);

  const widths = new Set<number>();
  const heights = new Set<number>();
  for (const tile of planResult.tiles) {
    widths.add(tile.sourceWidth);
    heights.add(tile.sourceHeight);
    assert.ok(tile.sourceWidth === 333 || tile.sourceWidth === 334);
    assert.ok(tile.sourceHeight === 222 || tile.sourceHeight === 223);
  }
  assert.deepEqual(
    [...widths].sort((a, b) => a - b),
    [333, 334],
  );
  assert.deepEqual(
    [...heights].sort((a, b) => a - b),
    [222, 223],
  );

  // The final row/column absorbs the rounding drift at the source edge.
  const lastColumn = tilesInColumn(planResult.tiles, 2);
  const lastRow = tilesInRow(planResult.tiles, 2);
  for (const tile of lastColumn) assert.equal(tile.sourceX + tile.sourceWidth, 1001);
  for (const tile of lastRow) assert.equal(tile.sourceY + tile.sourceHeight, 667);
});

test("the smallest accepted source (2 px per tile) still slices cleanly", () => {
  for (const grid of NODE_FLOW_IMAGE_GRID_SIZES) {
    const planResult = plan(grid * 2, grid * 2, grid);
    assertTilesCoverSourceExactly(planResult, grid * 2, grid * 2);
    for (const tile of planResult.tiles) {
      assert.equal(tile.sourceWidth, 2);
      assert.equal(tile.sourceHeight, 2);
    }
  }
});

test("sources smaller than twice the grid throw imageTooSmall", () => {
  const tooSmall: Array<[number, number, NodeFlowImageGridSize]> = [
    [3, 100, 2],
    [100, 3, 2],
    [7, 100, 4],
    [100, 7, 4],
    [0, 100, 2],
    [100, 0, 2],
  ];
  for (const [width, height, grid] of tooSmall) {
    assert.throws(
      () => plan(width, height, grid),
      { message: "imageTooSmall" },
      `${width}×${height} cannot fit a ${grid}×${grid} grid`,
    );
  }

  // Exactly twice the grid is the documented minimum and must be accepted.
  assert.equal(plan(4, 4, 2).count, 4);
  assert.equal(plan(8, 8, 4).count, 16);
});

test("layout starts below the anchor and sizes columns/rows by their largest tile", () => {
  const positions = planNodeFlowImageGridLayout({
    anchor: { x: 100, y: 200, width: 300, height: 200 },
    grid: 2,
    tileSizes: [
      { width: 400, height: 300 },
      { width: 150, height: 100 },
      { width: 80, height: 120 },
      { width: 250, height: 220 },
    ],
  });

  // Column widths: 400 / 250. Row heights: 300 / 220. Default gap: 20.
  assert.deepEqual(positions, [
    { x: 100, y: 440 },
    { x: 520, y: 440 },
    { x: 100, y: 760 },
    { x: 520, y: 760 },
  ]);
});

test("layout uses the gap twice between the anchor and the first row", () => {
  const anchor = { x: 40, y: 50, width: 200, height: 100 };
  const tileSizes = [
    { width: 60, height: 60 },
    { width: 60, height: 60 },
    { width: 60, height: 60 },
    { width: 60, height: 60 },
  ];
  const explicitDefault = planNodeFlowImageGridLayout({ anchor, grid: 2, tileSizes, gap: 20 });
  assert.deepEqual(planNodeFlowImageGridLayout({ anchor, grid: 2, tileSizes }), explicitDefault);
  assert.deepEqual(explicitDefault, [
    { x: 40, y: 190 },
    { x: 120, y: 190 },
    { x: 40, y: 270 },
    { x: 120, y: 270 },
  ]);

  const custom = planNodeFlowImageGridLayout({ anchor, grid: 2, tileSizes, gap: 8 });
  assert.deepEqual(custom, [
    { x: 40, y: 166 },
    { x: 108, y: 166 },
    { x: 40, y: 234 },
    { x: 108, y: 234 },
  ]);
});

test("layout keeps row-major order for uneven 3×3 tiles", () => {
  const tileSizes = [
    { width: 120, height: 90 },
    { width: 80, height: 140 },
    { width: 200, height: 60 },
    { width: 60, height: 50 },
    { width: 100, height: 100 },
    { width: 40, height: 30 },
    { width: 150, height: 20 },
    { width: 90, height: 110 },
    { width: 70, height: 80 },
  ];
  const anchor = { x: 0, y: 0, width: 500, height: 300 };
  const gap = NODE_FLOW_IMAGE_GRID_GAP;
  const positions = planNodeFlowImageGridLayout({
    anchor,
    grid: 3,
    tileSizes,
    gap,
  });
  assert.equal(positions.length, 9);

  const columnWidths = [150, 100, 200];
  const rowHeights = [140, 100, 110];
  for (let index = 0; index < positions.length; index += 1) {
    const row = Math.floor(index / 3);
    const column = index % 3;
    assert.equal(positions[index].x, sum(columnWidths.slice(0, column)) + column * gap);
    assert.equal(
      positions[index].y,
      anchor.y + anchor.height + gap * 2 + sum(rowHeights.slice(0, row)) + row * gap,
    );
  }
  assert.deepEqual(positions[0], { x: 0, y: 340 });
  assert.deepEqual(positions[1], { x: 170, y: 340 });
  assert.deepEqual(positions[3], { x: 0, y: 500 });
  assert.deepEqual(positions[8], { x: 290, y: 620 });
});

test("layout returns no positions when there are no tiles", () => {
  assert.deepEqual(
    planNodeFlowImageGridLayout({
      anchor: { x: 10, y: 20, width: 30, height: 40 },
      grid: 2,
      tileSizes: [],
    }),
    [],
  );
});
