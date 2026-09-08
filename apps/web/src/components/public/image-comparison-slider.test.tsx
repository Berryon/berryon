import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ImageComparisonSlider } from "./image-comparison-slider";

test("comparison renders both labelled images without JavaScript and retains each caller's ratio", () => {
  for (const aspectRatio of [undefined, "4 / 3", "4 / 5"]) {
    const html = renderToStaticMarkup(
      createElement(ImageComparisonSlider, {
        before: {
          src: "https://cdn.berryon.art/source.webp",
          alt: "Original source",
          width: 888,
          height: 666,
        },
        after: {
          src: "https://cdn.berryon.art/result.webp",
          alt: "Generated result",
          width: 888,
          height: 666,
        },
        beforeLabel: "Before",
        afterLabel: "After",
        ariaLabel: "Compare the source and result",
        className: "border border-border",
        testId: "example-comparison",
        aspectRatio,
      }),
    );
    assert.ok(html.includes('data-testid="image-comparison-fallback"'));
    assert.ok(html.includes('data-testid="example-comparison"'));
    assert.ok(html.includes("border border-border"));
    assert.equal((html.match(/<img\b/g) ?? []).length, 2);
    assert.equal((html.match(/crossorigin="anonymous"/g) ?? []).length, 2);
    assert.equal((html.match(/<figcaption\b/g) ?? []).length, 2);
    assert.ok(html.includes("Before") && html.includes("After"));
    assert.ok(html.includes("Original source") && html.includes("Generated result"));
    assert.equal(html.split(`aspect-ratio:${aspectRatio ?? "1 / 1"}`).length - 1, 1);
    assert.match(
      html,
      new RegExp(`<figure[^>]*style="aspect-ratio:${aspectRatio ?? "1 / 1"}"`),
      "reserve the hydrated slider height on the outer frame",
    );
    assert.ok(!html.includes('type="range"'), "do not show an inert control before hydration");
  }
});
