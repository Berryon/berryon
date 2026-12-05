import assert from "node:assert/strict";
import { after, test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { homeCanvasShowcaseCopy } from "../../data/locales/home-canvas-showcase";
import { homeCapabilitiesCopy } from "../../data/locales/home-capabilities";
import { MARKETING_LOCALES } from "../../lib/i18n";
import { HomeCanvasShowcase } from "./HomeCanvasShowcase";
import { HomeHeroCanvasStage } from "./HomeHeroCanvasStage";

const dom = installDomTestGlobals();
after(() => dom.restore());

test("hero agent+canvas stage and 6-row showcase prerender cleanly without TVC video", () => {
  for (const locale of MARKETING_LOCALES) {
    const copy = homeCanvasShowcaseCopy[locale];
    const html = renderToStaticMarkup(
      <>
        <HomeHeroCanvasStage locale={locale} />
        <HomeCanvasShowcase locale={locale} />
      </>,
    );

    assert.ok(html.includes('data-testid="home-hero-canvas-stage"'), locale);
    assert.ok(html.includes('data-testid="home-hero-agent-panel"'), locale);
    assert.ok(html.includes('data-testid="home-studio-stage"'), locale);
    assert.equal(html.match(/data-canvas-showcase="/g)?.length, 6, `${locale}:6-rows`);
    assert.ok(!html.includes("<video"), `${locale}:no-video-spotlight`);

    const container = document.createElement("div");
    container.innerHTML = html;
    const text = container.textContent ?? "";

    for (const beat of copy.heroStage.beats) {
      assert.ok(text.includes(beat.label), `${locale}:beat:${beat.id}`);
    }
    for (const row of copy.rows) {
      assert.ok(text.includes(row.title), `${locale}:row:${row.id}`);
    }
    for (const section of homeCapabilitiesCopy[locale].sections) {
      assert.ok(
        html.includes(`data-testid="home-capability-${section.id}"`),
        `${locale}:capability:${section.id}`,
      );
    }
  }
});
