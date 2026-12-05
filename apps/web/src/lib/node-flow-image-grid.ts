/**
 * Local N×N image split for /flows image nodes (IM16).
 *
 * Deterministic, browser-only geometry: tiles are cut from the source pixels and never create a
 * generation task or spend credits. The UI renders the plan/layout; the derivative layer owns the
 * canvas work.
 */

export const NODE_FLOW_IMAGE_GRID_SIZES = [2, 3, 4] as const;

export type NodeFlowImageGridSize = (typeof NODE_FLOW_IMAGE_GRID_SIZES)[number];

/** 0-based grid cell whose source* fields are the source image pixel rectangle. */
export interface NodeFlowImageGridTile {
  column: number;
  row: number;
  sourceX: number;
  sourceY: number;
  sourceWidth: number;
  sourceHeight: number;
}

export interface NodeFlowImageGridPlan {
  grid: NodeFlowImageGridSize;
  columns: number;
  rows: number;
  count: number;
  tiles: NodeFlowImageGridTile[];
}

/** Canvas gap used both between tiles and between the source node and the result grid. */
export const NODE_FLOW_IMAGE_GRID_GAP = 20;

export interface NodeFlowImageGridLayoutInput {
  anchor: { x: number; y: number; width: number; height: number };
  grid: NodeFlowImageGridSize;
  tileSizes: { width: number; height: number }[];
  gap?: number;
}

/** Error message the UI maps to a localized "image too small to split" copy. */
export const NODE_FLOW_IMAGE_GRID_TOO_SMALL_MESSAGE = "imageTooSmall";

/**
 * Integer edges that partition `span` into `parts` contiguous segments.
 * Every edge is rounded except the final one, which is pinned to `span`, so the last
 * row/column absorbs any rounding drift and the whole source stays covered.
 */
function buildIntegerEdges(span: number, parts: number): number[] {
  const edges: number[] = [0];
  for (let index = 1; index < parts; index += 1) {
    edges.push(Math.round((span * index) / parts));
  }
  edges.push(span);
  return edges;
}

function normalizeSourceDimension(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

/**
 * Plan the tile rectangles for a `grid × grid` split.
 *
 * Guarantees: `count === grid²`, row-major tile order, every tile is at least 1×1 pixel, tiles are
 * integer-aligned, seamless (no overlap and no gap), and together they cover the source exactly.
 * Throws `imageTooSmall` when either dimension cannot fit `grid` tiles of at least 2 px each.
 */
export function planNodeFlowImageGridTiles(
  source: { width: number; height: number },
  grid: NodeFlowImageGridSize,
): NodeFlowImageGridPlan {
  const width = normalizeSourceDimension(source.width);
  const height = normalizeSourceDimension(source.height);
  const minimumSpan = grid * 2;
  if (width < minimumSpan || height < minimumSpan) {
    throw new Error(NODE_FLOW_IMAGE_GRID_TOO_SMALL_MESSAGE);
  }

  const columnEdges = buildIntegerEdges(width, grid);
  const rowEdges = buildIntegerEdges(height, grid);
  const tiles: NodeFlowImageGridTile[] = [];
  for (let row = 0; row < grid; row += 1) {
    for (let column = 0; column < grid; column += 1) {
      tiles.push({
        column,
        row,
        sourceX: columnEdges[column],
        sourceY: rowEdges[row],
        sourceWidth: columnEdges[column + 1] - columnEdges[column],
        sourceHeight: rowEdges[row + 1] - rowEdges[row],
      });
    }
  }

  return { grid, columns: grid, rows: grid, count: grid * grid, tiles };
}

/**
 * Place the planned tiles below the source node, row-major.
 *
 * Columns start at `anchor.x`; each column advances by that column's widest tile + gap. Rows start
 * at `anchor.y + anchor.height + gap * 2`; each row advances by that row's tallest tile + gap.
 * The returned array matches `tileSizes` order and length.
 */
export function planNodeFlowImageGridLayout(
  input: NodeFlowImageGridLayoutInput,
): { x: number; y: number }[] {
  const { anchor, grid, tileSizes } = input;
  const gap = Math.max(0, input.gap ?? NODE_FLOW_IMAGE_GRID_GAP);
  if (tileSizes.length === 0) return [];

  const rows = Math.ceil(tileSizes.length / grid);
  const columnWidths = Array.from({ length: grid }, () => 0);
  const rowHeights = Array.from({ length: rows }, () => 0);
  tileSizes.forEach((size, index) => {
    const column = index % grid;
    const row = Math.floor(index / grid);
    columnWidths[column] = Math.max(columnWidths[column], size.width);
    rowHeights[row] = Math.max(rowHeights[row], size.height);
  });

  const columnOffsets: number[] = [];
  let x = anchor.x;
  for (let column = 0; column < grid; column += 1) {
    columnOffsets.push(x);
    x += columnWidths[column] + gap;
  }

  const rowOffsets: number[] = [];
  let y = anchor.y + anchor.height + gap * 2;
  for (let row = 0; row < rows; row += 1) {
    rowOffsets.push(y);
    y += rowHeights[row] + gap;
  }

  return tileSizes.map((_size, index) => ({
    x: columnOffsets[index % grid],
    y: rowOffsets[Math.floor(index / grid)],
  }));
}
