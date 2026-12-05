import assert from "node:assert/strict";
import { after, test } from "node:test";
import { within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { homeStudioStoryCopy, homeStudioStoryMedia } from "../../data/locales/home-studio-story";
import { MARKETING_LOCALES } from "../../lib/i18n";
import { marketingAssets } from "../../lib/marketing-assets";
import { HomeInfiniteCanvasFinale } from "./HomeInfiniteCanvasFinale";
import { HomeStudioStory, STUDIO_STAGE_ACT_COUNT } from "./HomeStudioStory";

const dom = installDomTestGlobals();
after(() => dom.restore());

test("studio story media paths are all published in the R2 marketing manifest", () => {
  for (const [key, src] of Object.entries(homeStudioStoryMedia)) {
    const asset = marketingAssets[src];
    assert.ok(asset && asset.bytes > 0, `Unpublished studio story asset ${key}: ${src}`);
    assert.ok(asset.url.startsWith("https://"), `Expected CDN URL for ${src}`);
  }
});

test("studio story and infinite canvas finale prerender across all marketing locales", () => {
  for (const locale of MARKETING_LOCALES) {
    const container = document.createElement("div");
    container.innerHTML = renderToStaticMarkup(
      <>
        <HomeStudioStory locale={locale} />
        <HomeInfiniteCanvasFinale launchHref="/app?intent=test" locale={locale} />
      </>,
    );
    const copy = homeStudioStoryCopy[locale];
    const stage = within(container);
    const tablist = stage.getByRole("tablist", { name: copy.stepNavLabel });
    const tabs = within(tablist).getAllByRole("tab");

    // Acts 1–4 play in the sticky stage; act 5 opens the canvas finale.
    assert.equal(tabs.length, STUDIO_STAGE_ACT_COUNT, locale);
    assert.equal(container.querySelectorAll("[data-studio-act]").length, copy.acts.length, locale);
    assert.equal(tabs[0]?.getAttribute("aria-selected"), "true", locale);
    assert.ok(container.innerHTML.includes(copy.projectName), locale);
    for (const act of copy.acts) {
      assert.ok(container.innerHTML.includes(act.title), `${locale}:${act.id}`);
    }
    assert.ok(container.innerHTML.includes(copy.canvasFinale.title), `${locale}:finale`);
    assert.ok(container.innerHTML.includes('href="/app?intent=test"'), `${locale}:launch`);
    assert.ok(container.innerHTML.includes('data-testid="home-infinite-canvas-finale"'), locale);

    const stageImages = Array.from(
      container.querySelectorAll('[data-testid="home-studio-stage"] img'),
    );
    const priorityImages = stageImages.filter(
      (img) => img.getAttribute("fetchpriority") === "high",
    );
    assert.equal(priorityImages.length, 1, `${locale}: one high-priority prototype image`);
    for (const img of stageImages) {
      if (img === priorityImages[0]) continue;
      assert.equal(img.getAttribute("loading"), "lazy", `${locale}: off-initial image lazy`);
    }

    const finaleVideo = container.querySelector(
      '[data-testid="home-infinite-canvas-finale"] video',
    );
    assert.ok(finaleVideo, `${locale}: finale video present`);
    assert.equal(
      finaleVideo.getAttribute("preload"),
      "none",
      `${locale}: defer 2.7MB launch video`,
    );
    assert.equal(finaleVideo.hasAttribute("autoplay"), false, `${locale}: no eager autoplay`);
  }
});
