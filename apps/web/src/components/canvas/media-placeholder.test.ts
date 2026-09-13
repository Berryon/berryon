import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { createInstance } from "i18next";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { canvas as en } from "@/locales/en/canvas";
import { canvas as zh } from "@/locales/zh-CN/canvas";
import { MediaPlaceholder } from "./media-placeholder";

const source = readFileSync(resolve(import.meta.dirname, "./media-placeholder.tsx"), "utf8");
const globalStyles = readFileSync(resolve(import.meta.dirname, "../../index.css"), "utf8");

test("placeholder dimensions are layout-only and are not presented as output pixels", () => {
  assert.match(source, /frameWidth: number \| string/);
  assert.match(source, /frameHeight: number \| string/);
  assert.match(source, /width: frameWidth/);
  assert.match(source, /height: frameHeight/);
  assert.doesNotMatch(source, /Math\.round\(frameWidth\)/);
  assert.doesNotMatch(source, /Math\.round\(frameHeight\)/);
  assert.doesNotMatch(source, /×/);
  assert.match(globalStyles, /prefers-reduced-motion: reduce/);
  assert.match(globalStyles, /\.berryon-placeholder-shine \{\s*animation: none;/);
});

test("draft cards explain the next step in both languages without showing it during generation", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { canvas: en }, "zh-CN": { canvas: zh } } });
  for (const [language, copy] of [
    ["en", en],
    ["zh-CN", zh],
  ] as const) {
    await i18n.changeLanguage(language);
    for (const mediaType of ["image", "video"] as const) {
      const render = (status: "draft" | "generating") =>
        renderToStaticMarkup(
          createElement(
            I18nextProvider,
            { i18n },
            createElement(MediaPlaceholder, {
              mediaType,
              status,
              frameWidth: 400,
              frameHeight: 300,
            }),
          ),
        );
      const title = copy.rail.copy[`${mediaType}Draft`];
      const nextStep = copy.rail.copy[`${mediaType}Next`];
      assert.ok(render("draft").includes(title));
      assert.ok(render("draft").includes(nextStep));
      assert.ok(!render("generating").includes(title));
    }
  }
});
