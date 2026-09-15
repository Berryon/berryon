import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LoadingScreen } from "./loading-screen";

test("loading is available in server markup without a canvas or animation runtime", () => {
  const markup = renderToStaticMarkup(createElement(LoadingScreen));
  assert.match(markup, /<output[^>]*aria-live="polite"/);
  assert.match(markup, /Loading\.\.\./);
  assert.match(markup, /href="\/assets\/loading-cake.webp"/);
  assert.match(markup, /href="\/assets\/loading-logo.webp"/);
  assert.doesNotMatch(markup, /<canvas|berryon-loader-fallback/);
});

test("simultaneous loading marks have independent blueberry clips and cake filters", () => {
  const markup = renderToStaticMarkup(
    createElement("div", null, createElement(LoadingScreen), createElement(LoadingScreen)),
  );
  const ids = [...markup.matchAll(/<clipPath id="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, 2);
  for (const id of ids) assert.ok(markup.includes(`clip-path="url(#${id})"`));
  const filterIds = [...markup.matchAll(/<filter id="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(filterIds).size, 2);
  for (const id of filterIds) assert.ok(markup.includes(`filter="url(#${id})"`));
});

test("reduced motion preserves a static logo instead of hiding the loader", () => {
  const css = readFileSync(new URL("../index.css", import.meta.url), "utf8");
  const reducedMotion = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(
    reducedMotion,
    /\.berryon-loading-berry,\s*\.berryon-loading-shadow\s*\{\s*animation: none;/,
  );
  assert.match(reducedMotion, /\.berryon-loading-cake\s*\{\s*filter: none;/);
  assert.doesNotMatch(reducedMotion, /\.berryon-loading-mark\s*\{[^}]*display: none/);
});
