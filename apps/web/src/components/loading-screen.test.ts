import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BerryonLoader } from "./common/berryon-loader";
import { screenTiming } from "./common/loader-timing";
import { LoadingScreen } from "./loading-screen";

test("initial HTML has an English announcement, a decorative vector mark and delayed visual copy", () => {
  const render = () => renderToStaticMarkup(createElement(LoadingScreen, { label: "Loading" }));
  const html = render();
  assert.equal(render(), html);
  assert.match(html, /fixed inset-0/);
  assert.match(html, /<output[^>]*aria-live="polite"/);
  assert.match(html, /class="sr-only">Loading</);
  assert.match(html, /<svg[^>]*aria-hidden="true"/);
  assert.equal([...html.matchAll(/pathLength="100"/g)].length, 3);
  assert.match(html, /berry-loader-copy[^>]*aria-hidden="true">Loading</);
  assert.doesNotMatch(html, /<image|<filter|--loader-phase/);
  const embedded = renderToStaticMarkup(
    createElement(LoadingScreen, { fullScreen: false, label: "Opening canvas" }),
  );
  assert.doesNotMatch(embedded, /fixed inset-0/);
  assert.match(embedded, /Opening canvas/);
});

test("region instances use their own gradients, inline orbits inherit their color", () => {
  const region = () => createElement(BerryonLoader, { size: "region", label: "Loading assets" });
  const markup = renderToStaticMarkup(createElement("div", null, region(), region()));
  const ids = [...markup.matchAll(/<linearGradient id="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, 2);
  for (const id of ids) assert.ok(markup.includes(`stroke="url(#${id})"`));
  const inline = renderToStaticMarkup(createElement(BerryonLoader, { size: "inline" }));
  assert.match(inline, /width="16"/);
  assert.doesNotMatch(inline, /linearGradient/);
});

test("screen handoffs share phase and copy deadline across overlaps and brief gaps", () => {
  const start = screenTiming(5000);
  assert.equal(start.revealDelay, 250);
  assert.equal(start.copyDelay, 2000);
  const active = { firstShownAt: start.firstShownAt, lastUnmountAt: null };
  assert.equal(screenTiming(5130, active).elapsed, 130);
  const session = { ...active, lastUnmountAt: 6900 };
  assert.deepEqual(screenTiming(7050, session), {
    firstShownAt: 5000,
    elapsed: 2050,
    revealDelay: 0,
    copyDelay: -50,
  });
  assert.equal(screenTiming(7900, session).copyDelay, -900);
  assert.deepEqual(screenTiming(7901, session), screenTiming(7901));
});
