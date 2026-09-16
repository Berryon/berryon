import assert from "node:assert/strict";
import test from "node:test";
import { MARKETING_LOCALES } from "../lib/i18n";
import { homeCanvasChatCopy } from "./locales/home-canvas-chat";
import { type HomeCapabilitySectionCopy, homeCapabilitiesCopy } from "./locales/home-capabilities";
import { homeToolsCopy } from "./locales/home-tools";

const capabilityIds = [
  "remove-background",
  "remix",
  "expand-canvas",
  "compare",
  "upscale",
] as const;

test("homepage canvas chat copy is localized and share a transcript shape", () => {
  const englishIds = homeCanvasChatCopy.en.examples.flatMap((example) =>
    example.messages.map((message) => message.id),
  );

  for (const locale of MARKETING_LOCALES) {
    const copy = homeCanvasChatCopy[locale];
    const messages = copy.examples.flatMap((example) => example.messages);
    assert.equal(copy.examples.length, 3);
    assert.equal(messages.length, englishIds.length);
    assert.deepEqual(
      messages.map((message) => message.id),
      englishIds,
    );
    assert.ok(copy.panelTitle.length > 0);
    assert.ok(copy.sendLabel.length > 0);
    assert.equal(copy.modes.length, 3);
    assert.deepEqual(
      copy.examples.map((example) => example.mode),
      ["agent", "image", "video"],
    );
    assert.equal(
      copy.examples[0].messages.some((message) => message.role === "assistant"),
      true,
    );
    assert.equal(
      copy.examples[1].messages.some((message) => message.role === "assistant"),
      false,
    );
    assert.equal(
      copy.examples[2].messages.some((message) => message.role === "assistant"),
      false,
    );
  }
});

test("homepage capability sections stay in one job order across locales", () => {
  for (const locale of MARKETING_LOCALES) {
    const ids = homeCapabilitiesCopy[locale].sections.map((section) => section.id);
    assert.deepEqual(ids, [...capabilityIds]);
    assert.equal(homeCapabilitiesCopy[locale].sections.length, 5);
  }

  assert.match(homeCapabilitiesCopy.en.sections[3].href, /gpt-image-2-vs-nano-banana-2/);
  assert.match(homeCapabilitiesCopy["zh-CN"].sections[3].href, /gpt-image-2-vs-nano-banana-2/);
  assert.equal(homeCapabilitiesCopy.ja.sections[3].href, "/gpt-image-2");
  assert.equal(homeCapabilitiesCopy.ko.sections[3].href, "/gpt-image-2");
});

test("homepage capability visuals use distinct real assets, not a repeated serum pair", () => {
  const english = homeCapabilitiesCopy.en.sections;
  const visualSources = (section: HomeCapabilitySectionCopy) => {
    if (section.visual.kind === "slider") {
      return [section.visual.beforeSrc, section.visual.afterSrc];
    }
    if (section.visual.kind === "pair") {
      return [section.visual.leftSrc, section.visual.rightSrc];
    }
    return [section.visual.src];
  };

  for (const locale of MARKETING_LOCALES) {
    const sections = homeCapabilitiesCopy[locale].sections;
    assert.deepEqual(sections.flatMap(visualSources), english.flatMap(visualSources));
  }

  const byId = Object.fromEntries(english.map((section) => [section.id, section]));
  assert.equal(byId["remove-background"]?.visual.kind, "pair");
  assert.equal(byId.remix?.visual.kind, "slider");
  assert.equal(byId["expand-canvas"]?.visual.kind, "pair");
  assert.equal(byId.compare?.visual.kind, "pair");
  assert.equal(byId.upscale?.visual.kind, "slider");

  if (byId["remove-background"]?.visual.kind === "pair") {
    assert.equal(
      byId["remove-background"].visual.leftSrc,
      "/home-capabilities/background-removal-before.webp",
    );
    assert.equal(
      byId["remove-background"].visual.rightSrc,
      "/home-capabilities/background-removal-after.webp",
    );
    assert.equal(
      "rightBackdrop" in byId["remove-background"].visual &&
        byId["remove-background"].visual.rightBackdrop,
      "checkerboard",
    );
  }
  if (byId.remix?.visual.kind === "slider") {
    assert.equal(byId.remix.visual.beforeSrc, "/home-capabilities/remix-running-day.webp");
    assert.equal(byId.remix.visual.afterSrc, "/home-capabilities/remix-running-night.webp");
  }
  if (byId["expand-canvas"]?.visual.kind === "pair") {
    assert.equal(
      byId["expand-canvas"].visual.leftSrc,
      "/home-capabilities/outpaint-chair-square.webp",
    );
    assert.equal(
      byId["expand-canvas"].visual.rightSrc,
      "/home-capabilities/outpaint-chair-wide.webp",
    );
  }
  if (byId.compare?.visual.kind === "pair") {
    assert.equal(byId.compare.visual.leftSrc, "/home-capabilities/compare-gpt-image-2.webp");
    assert.equal(byId.compare.visual.rightSrc, "/home-capabilities/compare-nano-banana-2.webp");
  }
  if (byId.upscale?.visual.kind === "slider") {
    assert.equal(byId.upscale.visual.beforeSrc, "/home-capabilities/upscale-before.webp");
    assert.equal(byId.upscale.visual.afterSrc, "/home-capabilities/upscale-after.webp");
    assert.equal(byId.upscale.visual.aspectRatio, "4 / 3");
    assert.equal(byId.upscale.visual.beforeWidth, 384);
    assert.equal(byId.upscale.visual.beforeHeight, 288);
    assert.equal(byId.upscale.visual.afterWidth, 1536);
    assert.equal(byId.upscale.visual.afterHeight, 1152);
  }

  const joined = JSON.stringify(homeCapabilitiesCopy);
  assert.equal(joined.includes("reframe-canvas"), false);
  assert.equal(joined.includes("upscaler-product"), false);
  assert.equal(joined.includes("background-input"), false);
  assert.equal(joined.includes("portrait-original"), false);
  assert.equal(joined.includes("generate-canvas"), false);
  assert.equal(joined.includes("relationship-map-poster"), false);
  assert.equal(joined.includes("campaign map"), false);

  const aurelPattern = /Aurel|serum|精华|セラム|세럼/i;
  for (const locale of MARKETING_LOCALES) {
    for (const section of homeCapabilitiesCopy[locale].sections) {
      const blob = `${section.title}\n${section.body}\n${JSON.stringify(section.visual)}`;
      assert.equal(aurelPattern.test(blob), false, `${locale} ${section.id} leaked serum copy`);
    }
  }
});

test("homepage supporting tools keep the same hrefs and include woodcut", () => {
  const hrefs = homeToolsCopy.en.supportingTools.map((tool) => tool.href);
  assert.ok(hrefs.includes("/ai-woodcut-generator"));
  assert.ok(hrefs.includes("/ai-etching-generator"));
  assert.ok(hrefs.includes("/ai-linocut-generator"));
  assert.ok(hrefs.includes("/ai-silkscreen-generator"));
  assert.ok(hrefs.indexOf("/ai-woodcut-generator") > hrefs.indexOf("/photo-to-oil-painting"));
  assert.ok(hrefs.indexOf("/ai-etching-generator") > hrefs.indexOf("/ai-woodcut-generator"));
  assert.ok(hrefs.indexOf("/ai-linocut-generator") > hrefs.indexOf("/ai-etching-generator"));
  assert.ok(hrefs.indexOf("/ai-silkscreen-generator") > hrefs.indexOf("/ai-linocut-generator"));
  for (const locale of MARKETING_LOCALES) {
    assert.deepEqual(
      homeToolsCopy[locale].supportingTools.map((tool) => tool.href),
      hrefs,
    );
    assert.equal(
      /serum|精华|セラム|세럼/i.test(
        homeToolsCopy[locale].supportingTools
          .map((tool) => `${tool.label}\n${tool.body}`)
          .join("\n"),
      ),
      false,
    );
  }
});

test("homepage layerize spotlight copy describes the desk workspace, not skincare", () => {
  for (const locale of MARKETING_LOCALES) {
    const featured = `${homeToolsCopy[locale].featured.title}\n${homeToolsCopy[locale].featured.body}\n${homeToolsCopy[locale].featured.sourceAlt}`;
    const layerAlts = homeToolsCopy[locale].layers.map((layer) => layer.alt).join("\n");
    assert.equal(
      /skincare|serum|护肤|精华|スキンケア|세럼/i.test(`${featured}\n${layerAlts}`),
      false,
    );
  }
  assert.match(homeToolsCopy.en.featured.sourceAlt, /desk|notebook|camera/i);
  assert.match(homeToolsCopy.en.layers[0].alt, /camera/i);
});
