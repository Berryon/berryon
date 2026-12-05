import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  aiAvatarVideoAssets,
  aiAvatarVideoOg,
} from "../../../marketing/data/ai-avatar-video-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import LiminalAiAlternativePage, { meta } from "./liminal-ai-alternative";

const route = "/liminal-ai-alternative";
const bannedPattern =
  /best-in-class|state-of-the-art|world's best|#1 |industry-leading|outperforms|guaranteed/i;

test("liminal alternative page renders comparison, guidance and FAQ", () => {
  const html = renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [route] },
      createElement(LiminalAiAlternativePage),
    ),
  );

  assert.match(html, /<h1[^>]*>[\s\S]*Liminal AI alternative[\s\S]*<\/h1>/);
  assert.ok(html.includes('data-testid="comparison"'));
  assert.ok(html.includes(marketingAssetUrl(aiAvatarVideoAssets.presenter.poster)));
  for (const text of [
    "What Liminal AI does",
    "Which one fits your work",
    "How to make avatar video with Berryon",
    "Liminal AI vs Berryon",
  ]) {
    assert.ok(html.includes(text), text);
  }
  for (const row of ["Pricing model", "Voice", "Avatar video", "Best for"]) {
    assert.ok(html.includes(row), row);
  }
  for (const question of [
    "Is Berryon a drop-in replacement for Liminal AI?",
    "How does pricing compare?",
    "Does Berryon clone voices?",
    "Can I try Berryon without a subscription?",
  ]) {
    assert.ok(html.includes(question), question);
  }
  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 2);
  assert.ok(html.includes('"@type":"Article"'));
  assert.ok(html.includes('"@type":"FAQPage"'));
  assert.equal(bannedPattern.test(html), false);

  const metadata = meta({ location: { pathname: route } } as Parameters<typeof meta>[0]) ?? [];
  const serialized = JSON.stringify(metadata);
  assert.ok(serialized.includes('"canonical","href":"https://berryon.ai/liminal-ai-alternative"'));
  assert.ok(serialized.includes(marketingAssetUrl(aiAvatarVideoOg.src)));
});
