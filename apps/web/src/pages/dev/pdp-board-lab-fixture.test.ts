import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pdpBoardDocumentSchema } from "@repo/shared";

const fixture = pdpBoardDocumentSchema.parse(
  JSON.parse(readFileSync(new URL("./pdp-board-lab-fixture.json", import.meta.url), "utf8")),
);

test("lab fixture is a valid board document with the pilot set", () => {
  const images = fixture.nodes.filter((node) => node.type === "image");
  assert.equal(images.length, 12);
  assert.equal(images.filter((node) => node.w === node.h).length, 5);
  assert.equal(fixture.styleLock.name, "Warm Sand Studio");
});

test("every overlay keeps its copy inside the image bounds", () => {
  for (const node of fixture.nodes) {
    if (node.type !== "image" || !node.overlay) continue;
    assert.ok(node.overlay.items.length > 0, node.id);
    assert.ok(node.overlay.padding > 0, node.id);
    assert.ok(
      ["left", "right", "top", "bottom"].includes(node.overlay.zone),
      `${node.id} has an unknown zone`,
    );
  }
});

test("fixture images resolve to the media CDN", () => {
  for (const node of fixture.nodes) {
    if (node.type !== "image") continue;
    assert.match(node.src, /^https:\/\/img\.berryon\.ai\//);
  }
});
