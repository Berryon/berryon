import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  MAX_VISIBLE_REFERENCE_STACK_ITEMS,
  getReferenceStackLayout,
  getVisibleReferenceStackItems,
} from "./reference-image-stack";

test("getReferenceStackLayout returns stable collapsed and expanded transforms by index", () => {
  assert.deepEqual(getReferenceStackLayout(0), {
    collapsed: { x: 0, y: 0, rotate: -8, zIndex: 30 },
    expanded: { x: 0, y: 0, rotate: -4, zIndex: 30 },
  });
  assert.deepEqual(getReferenceStackLayout(1), {
    collapsed: { x: 7, y: 2, rotate: 5, zIndex: 29 },
    expanded: { x: 42, y: -2, rotate: 3, zIndex: 29 },
  });
  assert.deepEqual(getReferenceStackLayout(6), getReferenceStackLayout(1));
});

test("getReferenceStackLayout returns portrait card transforms for the home stack", () => {
  assert.deepEqual(getReferenceStackLayout(0, "portrait"), {
    collapsed: { x: 14, y: 4, rotate: -5, zIndex: 30 },
    expanded: { x: 0, y: 4, rotate: -8, zIndex: 30 },
  });
  assert.deepEqual(getReferenceStackLayout(1, "portrait"), {
    collapsed: { x: 2, y: 7, rotate: 7, zIndex: 29 },
    expanded: { x: 60, y: 2, rotate: 5, zIndex: 29 },
  });
  assert.deepEqual(getReferenceStackLayout(6, "portrait"), getReferenceStackLayout(1, "portrait"));
});

test("getVisibleReferenceStackItems caps visible images and reports overflow", () => {
  const items = Array.from({ length: MAX_VISIBLE_REFERENCE_STACK_ITEMS + 2 }, (_, index) => ({
    id: `ref-${index}`,
    src: `https://img.berryon.art/ref-${index}.png`,
    locked: false,
  }));

  const visible = getVisibleReferenceStackItems(items);

  assert.equal(visible.items.length, MAX_VISIBLE_REFERENCE_STACK_ITEMS);
  assert.equal(visible.overflowCount, 2);
  assert.equal(visible.items[0]?.id, "ref-0");
});
