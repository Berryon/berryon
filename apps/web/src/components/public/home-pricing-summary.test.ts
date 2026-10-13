import assert from "node:assert/strict";
import test from "node:test";
import {
  BERRYON_SUBSCRIPTION_PLANS,
  CREDIT_PACKAGES,
  getSubscriptionMonthlyPriceUsd,
} from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getLocalizedPublicPath } from "@/lib/public-locale";
import { localeHtmlLang, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { HomePricingSummary } from "./home-pricing-summary";

test("homepage prices reflect the credit pack and monthly billing price across locales", () => {
  const pack = CREDIT_PACKAGES[0];
  const plan = BERRYON_SUBSCRIPTION_PLANS[0];
  for (const locale of MARKETING_LOCALES) {
    const html = renderToStaticMarkup(createElement(HomePricingSummary, { locale }));
    const text = html.replace(/<[^>]+>/g, " ");
    const money = new Intl.NumberFormat(localeHtmlLang[locale], {
      style: "currency",
      currency: "USD",
      currencyDisplay: "code",
    });
    assert.ok(text.includes(money.format(pack.price / 100)), locale);
    assert.ok(text.includes(money.format(getSubscriptionMonthlyPriceUsd(plan, "monthly"))), locale);
    assert.ok(!text.includes(money.format(getSubscriptionMonthlyPriceUsd(plan, "annual"))), locale);
    const counts = new Intl.NumberFormat(localeHtmlLang[locale]);
    assert.ok(text.includes(counts.format(pack.credits)), locale);
    assert.ok(text.includes(counts.format(plan.monthlyCredits)), locale);
  }
});

test("homepage presents credit packs first and keeps both explicit payment destinations", () => {
  for (const locale of MARKETING_LOCALES) {
    const html = renderToStaticMarkup(createElement(HomePricingSummary, { locale }));
    const pricing = getLocalizedPublicPath("/pricing", locale);
    const credits = `href="${pricing}?tab=credits"`;
    const subscription = `href="${pricing}?tab=subscription"`;
    assert.ok(html.includes(credits), locale);
    assert.ok(html.includes(subscription), locale);
    assert.ok(html.indexOf(credits) < html.indexOf(subscription), locale);
  }
});
