import assert from "node:assert/strict";
import test from "node:test";
import { kelvinColor, LIGHT_DIRECTIONS, LIGHT_SPOTS, moveLight, nearestLight } from "./light-hint";

const channels = (color: string) => color.match(/\d+/g)!.slice(0, 3).map(Number);

test("every light can be picked where it is drawn", () => {
  for (const key of LIGHT_DIRECTIONS)
    assert.equal(nearestLight(LIGHT_SPOTS[key].x, LIGHT_SPOTS[key].y), key);
});

test("arrow keys move the light the way they point and reach every position", () => {
  assert.equal(moveLight("front", "ArrowUp"), "above");
  assert.equal(moveLight("front", "ArrowLeft"), "left");
  assert.equal(moveLight("front", "ArrowDown"), "back");
  assert.equal(moveLight("topLeft", "ArrowLeft"), "topLeft");
  assert.equal(moveLight("front", "Enter"), null);
  const seen = new Set(["front"]);
  for (const from of seen)
    for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"])
      seen.add(moveLight(from as "front", key)!);
  assert.equal(seen.size, LIGHT_DIRECTIONS.length);
});

test("the track runs from warm to cool", () => {
  const [warmRed, , warmBlue] = channels(kelvinColor(2000));
  const [coolRed, , coolBlue] = channels(kelvinColor(9000));
  assert.ok(warmRed > warmBlue + 100);
  assert.ok(coolBlue > coolRed);
});
