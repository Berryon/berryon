import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReleaseCampaign } from "@/lib/release-campaign";
import { AppEntryDialogs } from "./app-entry-dialogs";
import { ReleaseCampaignDialog } from "./release-campaign-dialog";
import { ReleaseLaunchBar, ReleaseLaunchBarView } from "./release-launch-bar";

const labels = { en: "x", "zh-CN": "x", ja: "x", ko: "x" };

function campaign(overrides: Partial<ReleaseCampaign> & { id: string }): ReleaseCampaign {
  return {
    modelId: "kling-v4-long-image",
    label: labels,
    href: "/kling-4-0",
    startedAt: "2026-11-20T00:00:00.000Z",
    activeDays: 30,
    ...overrides,
  };
}

function render(overrides: Partial<Parameters<typeof ReleaseLaunchBarView>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(ReleaseLaunchBarView, {
      campaigns: [],
      locale: "en",
      onOpenDialog: () => {},
      ...overrides,
    }),
  );
}

test("no active campaign renders nothing", () => {
  assert.equal(render(), "");
});

test("one campaign renders a single link without dots", () => {
  const html = render({ campaigns: [campaign({ id: "a", href: "/kling-4-0" })] });
  assert.match(html, /href="\/kling-4-0"/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /Explore/);
  assert.equal(html.includes('aria-label="1 / 1"'), false);
});

test("three campaigns stack newest first and expose dots", () => {
  const html = render({
    campaigns: [
      campaign({ id: "new", href: "/newest" }),
      campaign({ id: "mid", href: "/mid" }),
      campaign({ id: "old", href: "/oldest" }),
    ],
  });
  assert.match(html, /href="\/newest"/);
  assert.match(html, /aria-label="1 \/ 3"/);
  assert.match(html, /aria-label="3 \/ 3"/);
});

test("inactive slides are hidden from assistive tech and tab order", () => {
  const html = render({
    campaigns: [campaign({ id: "new" }), campaign({ id: "old", href: "/old" })],
  });
  assert.match(html, /aria-hidden="true"[^>]*inert=""/);
});

test("a dialog campaign does not open a new tab", () => {
  const html = render({
    campaigns: [campaign({ id: "a", href: "/seedream-5-5", target: "dialog" })],
    allowDialog: true,
  });
  assert.equal(html.includes('target="_blank"'), false);
});

test("the announcement link keeps the full bar width clickable", () => {
  const html = render({ campaigns: [campaign({ id: "a" })] });
  assert.match(html, /<a[^>]*class="[^"]*flex-1/);
});

test("inactive slides cannot catch pointer events", () => {
  const html = render({
    campaigns: [campaign({ id: "new" }), campaign({ id: "old", href: "/old" })],
  });
  assert.match(html, /aria-hidden="true"[^>]*pointer-events-none/);
});

test("the rotating container opts out of live-region announcements", () => {
  const html = render({ campaigns: [campaign({ id: "a" }), campaign({ id: "b" })] });
  assert.match(html, /aria-live="off"/);
});

test("a bar given a locale renders without router or i18n contexts", () => {
  assert.equal(renderToStaticMarkup(createElement(ReleaseLaunchBar, { locale: "en" })), "");
});

test("self-host mode suppresses the launch bar and release campaign dialogs without mounting inner hooks", () => {
  assert.equal(
    renderToStaticMarkup(createElement(ReleaseLaunchBar, { selfHostMode: true, fixed: true })),
    "",
  );
  assert.equal(
    renderToStaticMarkup(createElement(ReleaseCampaignDialog, { selfHostMode: true })),
    "",
  );
  assert.equal(renderToStaticMarkup(createElement(AppEntryDialogs, { selfHostMode: true })), "");
});
