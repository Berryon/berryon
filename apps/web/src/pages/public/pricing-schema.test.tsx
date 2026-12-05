import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { resolvePricingTab } from "../pricing";
import PricingPage from "./pricing";

test("public pricing describes the credit service, not a physical product", () => {
  for (const prefix of ["", "/zh-CN", "/ja", "/ko"]) {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [`${prefix}/pricing`] },
        createElement(PricingPage),
      ),
    );
    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(match);
    const schema = JSON.parse(match[1]);
    assert.equal(schema["@type"], "Service");
    assert.equal(schema.url, `https://berryon.ai${prefix}/pricing`);
    assert.equal(schema.provider.name, "Berryon");
    assert.ok(schema.offers.length > 0);
    assert.ok(
      schema.offers.every(
        (offer: { price: number; priceCurrency: string }) =>
          Number(offer.price) > 0 && offer.priceCurrency === "USD",
      ),
    );
    assert.equal(schema.aggregateRating, undefined);
  }
});

test("pricing renders both purchase paths and maps the tab query to a section", () => {
  for (const prefix of ["", "/zh-CN"]) {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [`${prefix}/pricing?tab=subscription`] },
        createElement(PricingPage),
      ),
    );
    assert.ok(html.includes('id="credit-packs"'), `${prefix}: credit packs section`);
    assert.ok(html.includes('id="subscription-plans"'), `${prefix}: plans section`);
    assert.ok(html.includes('id="pricing-faq-title"'), `${prefix}: faq section`);
    assert.ok(html.includes('id="subscription-plans-title"'), `${prefix}: plans heading`);
  }
});

test("tab query only selects which section the page scrolls to", () => {
  assert.equal(resolvePricingTab("?tab=subscription"), "subscription");
  assert.equal(resolvePricingTab("?tab=credits"), "credits");
  assert.equal(resolvePricingTab("?tab=other"), "credits");
  assert.equal(resolvePricingTab(""), "credits");
});
