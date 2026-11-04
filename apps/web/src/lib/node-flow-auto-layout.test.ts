import assert from "node:assert/strict";
import test from "node:test";
import { computeNodeFlowLayout } from "./node-flow-auto-layout.ts";
import type {
  NodeFlowAutoLayoutMode,
  NodeFlowLayoutNode,
  NodeFlowLayoutResult,
} from "./node-flow-layout-types.ts";

function node(id: string, x: number, y: number, width = 100, height = 100): NodeFlowLayoutNode {
  return { id, x, y, width, height };
}

function byId(results: readonly NodeFlowLayoutResult[]): Record<string, { x: number; y: number }> {
  return Object.fromEntries(results.map((result) => [result.id, { x: result.x, y: result.y }]));
}

function ids(entries: readonly { id: string }[]): string[] {
  return entries.map((entry) => entry.id);
}

test("row places nodes left to right in x/y order and keeps the top anchor", () => {
  const nodes = [
    node("b", 250, 10, 50, 80),
    node("a", 0, 50, 100, 100),
    node("c", 150, 200, 120, 60),
  ];
  const results = computeNodeFlowLayout(nodes, "row", 40);
  assert.deepEqual(
    results.map((result) => [result.id, result.x, result.y]),
    [
      ["b", 300, 10],
      ["a", 0, 10],
      ["c", 140, 10],
    ],
  );
});

test("column places nodes top to bottom in y/x order and keeps the left anchor", () => {
  const nodes = [
    node("a", 10, 0, 100, 100),
    node("b", 50, 300, 90, 50),
    node("c", 0, 150, 120, 80),
  ];
  const results = computeNodeFlowLayout(nodes, "column", 80);
  assert.deepEqual(
    results.map((result) => [result.id, result.x, result.y]),
    [
      ["a", 0, 0],
      ["b", 0, 340],
      ["c", 0, 180],
    ],
  );
});

test("grid uses ceil(sqrt(n)) columns, max cell size and reading order", () => {
  const nodes = [
    node("e", 0, 600, 90, 110),
    node("c", 0, 200, 80, 70),
    node("a", 100, 0, 100, 100),
    node("d", 0, 400, 120, 60),
    node("b", 300, 0, 200, 50),
  ];
  const results = computeNodeFlowLayout(nodes, "grid", 40);
  assert.deepEqual(ids(nodes), ["e", "c", "a", "d", "b"]);
  assert.deepEqual(byId(results), {
    a: { x: 0, y: 0 },
    b: { x: 240, y: 0 },
    c: { x: 480, y: 0 },
    d: { x: 0, y: 150 },
    e: { x: 240, y: 150 },
  });
  // ceil(sqrt(5)) === 3 columns: the third column exists and wraps after it.
  assert.equal(new Set(results.map((result) => result.x)).size, 3);
});

test("grid column count follows ceil(sqrt(n)) for square and non-square counts", () => {
  const four = [1, 2, 3, 4].map((index) => node(`n${index}`, index * 10, index * 10));
  const fourResults = byId(computeNodeFlowLayout(four, "grid", 10));
  assert.deepEqual(
    { n1: fourResults.n1, n2: fourResults.n2, n3: fourResults.n3, n4: fourResults.n4 },
    {
      n1: { x: 10, y: 10 },
      n2: { x: 120, y: 10 },
      n3: { x: 10, y: 120 },
      n4: { x: 120, y: 120 },
    },
  );

  const nine = Array.from({ length: 9 }, (_, index) => node(`m${index}`, index, index));
  const nineResults = byId(computeNodeFlowLayout(nine, "grid", 0));
  assert.equal(new Set(Object.values(nineResults).map((position) => position.x)).size, 3);
  assert.equal(new Set(Object.values(nineResults).map((position) => position.y)).size, 3);
});

test("anchor preserves the selection's min x and min y, including negative coordinates", () => {
  const nodes = [node("a", -50, 40), node("b", 150, 20), node("c", 20, 900)];
  assert.deepEqual(byId(computeNodeFlowLayout(nodes, "row", 40)), {
    a: { x: -50, y: 20 },
    b: { x: 230, y: 20 },
    c: { x: 90, y: 20 },
  });
  assert.deepEqual(byId(computeNodeFlowLayout(nodes, "column", 40)), {
    a: { x: -50, y: 160 },
    b: { x: -50, y: 20 },
    c: { x: -50, y: 300 },
  });
});

test("gap values 40, 80 and 120 change spacing deterministically", () => {
  const nodes = [node("a", 0, 0, 100, 50), node("b", 10, 100, 200, 80)];
  for (const gap of [40, 80, 120]) {
    assert.deepEqual(byId(computeNodeFlowLayout(nodes, "row", gap)), {
      a: { x: 0, y: 0 },
      b: { x: 100 + gap, y: 0 },
    });
    assert.deepEqual(byId(computeNodeFlowLayout(nodes, "column", gap)), {
      a: { x: 0, y: 0 },
      b: { x: 0, y: 50 + gap },
    });
  }
});

test("non-finite gaps fall back to the default and gaps are clamped to 0..1000", () => {
  const nodes = [node("a", 0, 0, 100, 50), node("b", 10, 100, 200, 80)];
  const expectedAtGap = (gap: number) => byId(computeNodeFlowLayout(nodes, "row", gap)).b.x;
  assert.equal(expectedAtGap(80), 180);
  for (const badGap of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.equal(expectedAtGap(badGap), expectedAtGap(80));
  }
  assert.equal(expectedAtGap(undefined as unknown as number), expectedAtGap(80));
  assert.equal(expectedAtGap(-50), 100);
  assert.equal(expectedAtGap(5_000), 1_100);
  assert.equal(expectedAtGap(0), 100);
});

test("an empty selection returns an empty array and a single node keeps its position", () => {
  assert.deepEqual(computeNodeFlowLayout([], "row", 80), []);
  assert.deepEqual(computeNodeFlowLayout([], "grid", 80), []);

  const single = [node("only", 500, -300, 40, 60)];
  for (const mode of ["row", "column", "grid"] as const) {
    assert.deepEqual(computeNodeFlowLayout(single, mode, 120), [{ id: "only", x: 500, y: -300 }]);
  }
});

test("duplicate ids keep the first occurrence and produce one result per unique id", () => {
  const nodes = [
    node("dup", 0, 0, 100, 100),
    node("dup", 500, 500, 10, 10),
    node("other", 100, 0, 50, 50),
  ];
  const results = computeNodeFlowLayout(nodes, "row", 80);
  assert.deepEqual(ids(results), ["dup", "other"]);
  assert.deepEqual(byId(results), {
    dup: { x: 0, y: 0 },
    other: { x: 180, y: 0 },
  });
});

test("input order does not change layout positions for any mode", () => {
  const nodes = [
    node("edge", 0, 0, 100, 100),
    node("center", 100, 100, 50, 50),
    node("corner", 200, 200, 120, 80),
    node("side", 100, 300, 60, 60),
  ];
  for (const mode of ["row", "column", "grid"] satisfies NodeFlowAutoLayoutMode[]) {
    const forward = byId(computeNodeFlowLayout(nodes, mode, 40));
    const reversed = byId(computeNodeFlowLayout([...nodes].reverse(), mode, 40));
    assert.deepEqual(reversed, forward, `mode ${mode} must not depend on input order`);
  }
});

test("identical coordinates use the id as a deterministic tiebreaker", () => {
  const tied = [node("b", 0, 0), node("a", 0, 0, 50, 50)];
  const expected: Record<NodeFlowAutoLayoutMode, Record<string, { x: number; y: number }>> = {
    row: { a: { x: 0, y: 0 }, b: { x: 50, y: 0 } },
    column: { a: { x: 0, y: 0 }, b: { x: 0, y: 50 } },
    grid: { a: { x: 0, y: 0 }, b: { x: 100, y: 0 } },
  };
  for (const mode of ["row", "column", "grid"] as const) {
    const forward = byId(computeNodeFlowLayout(tied, mode, 0));
    const reversed = byId(computeNodeFlowLayout([...tied].reverse(), mode, 0));
    assert.deepEqual(reversed, forward);
    assert.deepEqual(forward, expected[mode]);
  }
});

test("nodes with non-finite geometry are skipped instead of throwing", () => {
  const nodes = [
    node("x-nan", Number.NaN, 0),
    node("ok", 25, 25, 40, 60),
    node("width-inf", 0, 0, Number.POSITIVE_INFINITY, 10),
    node("height-nan", 0, 0, 10, Number.NaN),
    node("y-neg-inf", 0, Number.NEGATIVE_INFINITY),
  ];
  assert.deepEqual(computeNodeFlowLayout(nodes, "row", 80), [{ id: "ok", x: 25, y: 25 }]);

  const allInvalid = [node("bad", Number.NaN, 0)];
  assert.deepEqual(computeNodeFlowLayout(allInvalid, "grid", 80), []);
});

test("negative dimensions are treated as zero when arranging nodes", () => {
  const negative = [node("a", 0, 0, -100, -50), node("b", 10, 10)];
  const zero = [node("a", 0, 0, 0, 0), node("b", 10, 10)];
  for (const mode of ["row", "column", "grid"] as const) {
    assert.deepEqual(
      computeNodeFlowLayout(negative, mode, 40),
      computeNodeFlowLayout(zero, mode, 40),
    );
  }
});

test("unknown runtime modes fall back to grid instead of throwing", () => {
  const nodes = [node("a", 0, 0, 100, 100), node("b", 200, 200, 80, 60)];
  const fallback = computeNodeFlowLayout(nodes, "spiral" as NodeFlowAutoLayoutMode, 40);
  assert.deepEqual(fallback, computeNodeFlowLayout(nodes, "grid", 40));
});

test("input nodes and the input array are not mutated", () => {
  const nodes = [
    node("b", 200, 300, 90, 70),
    node("a", 0, 0, 100, 100),
    node("c", 100, 50, 60, 120),
  ];
  const snapshot = structuredClone(nodes);
  const results = computeNodeFlowLayout(nodes, "grid", 40);
  assert.deepEqual(nodes, snapshot);
  assert.deepEqual(ids(nodes), ["b", "a", "c"]);
  assert.deepEqual(
    results.map((result) => result.id),
    ["b", "a", "c"],
  );
  for (const result of results) {
    assert.deepEqual(Object.keys(result).sort(), ["id", "x", "y"]);
  }
});
