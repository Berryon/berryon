import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MODEL_REGISTRY } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getLocalizedModelPages } from "../../../marketing/data";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import ModelPage, { meta } from "./model-page";

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

test("Seedream 5.5 route publishes localized metadata, facts, FAQ, and generator", () => {
  const model = IMAGE_MODEL_REGISTRY["seedream-5.5"];
  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath("/seedream-5-5", locale);
    const page = getLocalizedModelPages(locale).find((item) => item.slug === "seedream-5-5");
    assert.ok(page, locale);

    const metadata = meta({ location: { pathname } } as Parameters<typeof meta>[0]);
    assert.ok(metadata);
    assert.ok(
      metadata.some((entry) => "title" in entry && entry.title === page.seo.title),
      locale,
    );
    assert.ok(
      metadata.some(
        (entry) =>
          "name" in entry && entry.name === "description" && entry.content === page.seo.description,
      ),
      locale,
    );

    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(ModelPage)),
    );
    const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "";
    assert.ok(h1.includes(escaped(page.title)), locale);
    assert.ok(
      metadata.some(
        (entry) =>
          "rel" in entry &&
          entry.rel === "canonical" &&
          entry.href === `https://berryon.ai${pathname}`,
      ),
      locale,
    );
    assert.ok(html.includes('data-testid="model-generator"'), locale);
    assert.ok(html.includes('data-testid="model-registry-facts"'), locale);
    assert.ok(html.includes(model.id), locale);
    assert.ok(html.includes(model.provider), locale);
    for (const size of model.supportedSizes) assert.ok(html.includes(size), `${locale} ${size}`);
    for (const ratio of model.supportedAspectRatios) {
      assert.ok(html.includes(ratio), `${locale} ${ratio}`);
    }
    for (const faq of page.faqs) {
      assert.ok(html.includes(escaped(faq.question)), `${locale} ${faq.question}`);
    }
    assert.ok(html.includes('data-testid="model-proofs"'), locale);
    for (const proof of page.proofs) {
      assert.ok(html.includes(proof.src), `${locale} ${proof.src}`);
      assert.ok(html.includes(escaped(proof.title)), `${locale} ${proof.title}`);
    }
    assert.ok(html.includes('"@type":"FAQPage"'), locale);
    assert.ok(html.includes('"@type":"SoftwareApplication"'), locale);
  }
});
