import assert from "node:assert/strict";
import test from "node:test";
import { applySvgColorOverrides, extractSvgPalette, SVG_TRANSPARENT_COLOR } from "./svg-palette";

test("extractSvgPalette parses hex, rgb(...) and gradient stop-color and clusters close shades", () => {
  const svg = `<svg viewBox="0 0 100 100">
    <defs>
      <linearGradient id="g1">
        <stop offset="0" stop-color="rgb(217,93,57)" />
        <stop offset="1" stop-color="#D75A33" />
      </linearGradient>
    </defs>
    <rect fill="#F6F3EC" />
    <path fill="rgb(28,38,66)" stroke="url(#g1)" />
    <circle fill="#F5F2EB" />
  </svg>`;

  const palette = extractSvgPalette(svg);
  assert.equal(palette.length, 3);
  assert.deepEqual(
    palette.map((s) => s.hex),
    ["#D95D39", "#F6F3EC", "#1C2642"],
  );
  assert.equal(palette[0].members.length, 2);
  assert.equal(palette[1].members.length, 2);
});

test("applySvgColorOverrides swaps all clustered hex/rgb/stop-color declarations", () => {
  const svg = `<svg viewBox="0 0 100 100">
    <defs><linearGradient id="g1"><stop offset="0" stop-color="rgb(217,93,57)"/></linearGradient></defs>
    <path fill="rgb(217,93,57)" />
    <rect fill="#D75A33" />
  </svg>`;

  const palette = extractSvgPalette(svg);
  const recolored = applySvgColorOverrides(svg, { [palette[0].hex]: "#2563EB" }, palette);
  assert.ok(!recolored.includes("rgb(217,93,57)"));
  assert.ok(!recolored.includes("#D75A33"));
  assert.equal(recolored.match(/#2563EB/g)?.length, 3);
});

test("applySvgColorOverrides supports transparent knockout across fill, stroke and stop-color", () => {
  const svg = `<svg viewBox="0 0 100 100">
    <defs><linearGradient id="g1"><stop offset="0" stop-color="#F5F4EE"/></linearGradient></defs>
    <rect fill="rgb(245,244,238)" stroke="#F6F5EF" width="100" height="100" />
  </svg>`;

  const palette = extractSvgPalette(svg);
  const cleared = applySvgColorOverrides(svg, { [palette[0].hex]: SVG_TRANSPARENT_COLOR }, palette);
  assert.ok(cleared.includes('fill="none"'));
  assert.ok(cleared.includes('stroke="none"'));
  assert.ok(cleared.includes('stop-opacity="0"'));
});

test("extractSvgPalette preserves >6 distinct clustered colors by default", () => {
  const colors = [
    "#111827",
    "#2563EB",
    "#16A34A",
    "#F97316",
    "#EF4444",
    "#8B5CF6",
    "#EAB308",
    "#EC4899",
    "#06B6D4",
  ];
  const paths = colors.map((c) => `<rect fill="${c}" />`).join("");
  const palette = extractSvgPalette(`<svg viewBox="0 0 10 10">${paths}</svg>`);
  assert.equal(palette.length, 9);
});
