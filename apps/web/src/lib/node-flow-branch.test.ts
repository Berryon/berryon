import assert from "node:assert/strict";
import test from "node:test";
import { resolveNodeFlowBranchSourceIds } from "./node-flow-branch.ts";

test("keeps the clicked node as the only source without a multi-selection", () => {
  assert.deepEqual(resolveNodeFlowBranchSourceIds("a", []), ["a"]);
  assert.deepEqual(resolveNodeFlowBranchSourceIds("a", ["a"]), ["a"]);
  assert.deepEqual(resolveNodeFlowBranchSourceIds("a", ["b", "c"]), ["a"]);
  // anchor included in a multi-selection: fan out from all selected (document order)
  assert.deepEqual(resolveNodeFlowBranchSourceIds("a", ["b", "a"]), ["b", "a"]);
});

test("fans out from every selected node in the given document order", () => {
  assert.deepEqual(resolveNodeFlowBranchSourceIds("b", ["a", "b", "c"]), ["a", "b", "c"]);
  assert.deepEqual(resolveNodeFlowBranchSourceIds("c", ["c", "a"]), ["c", "a"]);
});

test("deduplicates ids and ignores empty or non-string entries", () => {
  assert.deepEqual(resolveNodeFlowBranchSourceIds("a", ["a", "a", "b", "", "b"]), ["a", "b"]);
  assert.deepEqual(
    resolveNodeFlowBranchSourceIds("a", ["a", 42 as unknown as string, null as unknown as string]),
    ["a"],
  );
});

test("returns no sources for an empty anchor", () => {
  assert.deepEqual(resolveNodeFlowBranchSourceIds("", ["a", "b"]), []);
  assert.deepEqual(resolveNodeFlowBranchSourceIds(undefined as unknown as string, ["a"]), []);
});
