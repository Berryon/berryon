import assert from "node:assert/strict";
import test from "node:test";
import { getCreateMenuPosition } from "./create-menu-position";

test("source 51 opens left and up using scroll height rather than the border box", () => {
  assert.deepEqual(
    getCreateMenuPosition(
      { x: 1400, y: 850 },
      { offsetWidth: 288, scrollHeight: 564 },
      { width: 1470, height: 998 },
    ),
    { x: 1112, y: 286, transformOrigin: "288px 564px" },
  );
});

test("opens right and down when space is available", () => {
  assert.deepEqual(
    getCreateMenuPosition(
      { x: 100, y: 100 },
      { offsetWidth: 288, scrollHeight: 564 },
      { width: 1470, height: 998 },
    ),
    { x: 100, y: 100, transformOrigin: "0px 0px" },
  );
});

test("clamps to the gutter when neither direction can contain the menu", () => {
  assert.deepEqual(
    getCreateMenuPosition(
      { x: 100, y: 100 },
      { offsetWidth: 288, scrollHeight: 564 },
      { width: 300, height: 300 },
    ),
    { x: 12, y: 12, transformOrigin: "88px 88px" },
  );
});
