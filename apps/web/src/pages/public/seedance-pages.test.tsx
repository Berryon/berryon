import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getSeedance25Copy } from "../../../marketing/data/locales/seedance-2-5";
import { seedanceComparisons } from "../../../marketing/data/seedance-comparison";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import { getPublicRouteLocales } from "../../lib/public-locale";
import * as model from "./seedance-25";
import * as comparison from "./seedance-comparison";

const serumPattern = /serum|botanical|essence|植物精华|精华瓶|セラム|세럼/i;

test("Seedance model and comparison retain their content, URLs and locale metadata after migration", () => {
  for (const [locale, prefix] of [
    ["en", ""],
    ["zh-CN", "/zh-CN"],
  ] as const) {
    for (const [path, page] of [
      ["/seedance-2-5", model],
      ["/seedance-2-5-vs-2-0", comparison],
    ] as const) {
      const pathname = `${prefix}${path}`;
      assert.ok(publicPrerenderPaths.includes(pathname));
      assert.deepEqual(getPublicRouteLocales(pathname), ["en", "zh-CN"]);
      const html = renderToStaticMarkup(
        createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
      );
      if (page === model) {
        const copy = getSeedance25Copy(locale);
        assert.match(html, /id="seedance-2-5-prompt"/);
        assert.match(html, />540</);
        assert.match(html, /seedance-2-5-vs-2-0/);
        assert.match(html, /one-take-creation-flexible-referencing-introducing-seedance-2-5/);
        assert.match(html, new RegExp(`<h1[^>]*>\\s*${escapeRegExp(copy.h1)}\\s*</h1>`));
        assert.match(html, /href="#model-generator"/);
        const evidenceAt = html.indexOf('data-testid="seedance25-evidence"');
        const generatorAt = html.indexOf('id="model-generator"');
        assert.ok(evidenceAt >= 0 && generatorAt > evidenceAt);
        const evidenceHtml = html.slice(evidenceAt, generatorAt);
        assert.equal((evidenceHtml.match(/<video\b/g) ?? []).length, 2);
        assert.match(evidenceHtml, /volleyball-seedance-2\.5\.mp4/);
        assert.match(evidenceHtml, /pottery-seedance-2\.5\.mp4/);
        assert.doesNotMatch(evidenceHtml, /seedance-2\.0\./);
        assert.equal(serumPattern.test(html), false);
        assert.equal(serumPattern.test(JSON.stringify(copy)), false);
        const registeredPaths = new Set(
          publicRouteEntries.map(({ path }) => (path ? `/${path}` : "/")),
        );
        for (const [, destination] of copy.related) {
          assert.ok(registeredPaths.has(destination), `unregistered related route: ${destination}`);
          assert.ok(
            html.includes(`href="${getLocalizedPath(destination, locale)}"`),
            `missing rendered related link: ${destination}`,
          );
        }
      } else {
        assert.equal((html.match(/<video\b/g) ?? []).length, 4);
        assert.equal((html.match(/preload="none"/g) ?? []).length, 4);
        assert.match(html, /data-seek="14.5"/);
        assert.match(html, /volleyball-seedance-2.5.mp4/);
        assert.match(html, /lumiying.com/);
      }
      const metadata =
        page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
      assert.ok(
        metadata.some(
          (entry) =>
            "rel" in entry &&
            entry.rel === "canonical" &&
            entry.href === `https://berryon.ai${pathname}`,
        ),
      );
      assert.ok(
        !metadata.some(
          (entry) => "hrefLang" in entry && ["ja", "ko"].includes(String(entry.hrefLang)),
        ),
      );
    }
  }
});

test("Seedance 2.5 SERP titles target the model name", () => {
  const en = getSeedance25Copy("en");
  const zh = getSeedance25Copy("zh-CN");
  assert.equal(en.title, "Seedance 2.5 AI Video Generator | Berryon");
  assert.equal(en.h1, "Seedance 2.5 AI video generator");
  assert.equal(zh.title, "Seedance 2.5 AI 视频生成器 | Berryon");
  assert.equal(zh.h1, "Seedance 2.5 AI 视频生成器");
  const thirdParty = /byteplus|dreamina|\bapi\b/i;
  for (const copy of [en, zh]) {
    const beforeBrand = copy.title.split("|")[0]?.trim() ?? "";
    assert.ok(
      beforeBrand.length > 0 && beforeBrand.length <= 60,
      `${copy.title} (${beforeBrand.length})`,
    );
    assert.match(copy.title, /\| Berryon$/);
    assert.match(copy.title, /Seedance 2\.5/);
    assert.match(copy.h1, /Seedance 2\.5/);
    assert.ok(copy.description.length <= 160, copy.description);
    for (const field of [copy.title, copy.description, copy.h1, copy.intro]) {
      assert.equal(thirdParty.test(field), false, field);
    }
    const faqText = copy.faqs.flat().join("\n");
    assert.match(faqText, /BytePlus/);
    assert.match(faqText, /Dreamina/);
    assert.match(faqText, /API key/);
    assert.match(faqText, /public API|公开 API/);
    assert.doesNotMatch(faqText, /Berryon (offers|has|provides) a (public )?API/i);
  }
  assert.match(en.faqs.flat().join("\n"), /September 16, 2026/);
  assert.match(zh.faqs.flat().join("\n"), /2026 年 9 月 16 日/);
  for (const description of [en.description, zh.description]) {
    assert.match(description, /720p/);
    assert.match(description, /16:9/);
    assert.doesNotMatch(description, /\d+%/);
  }
  assert.match(en.description, /volleyball/i);
  assert.match(en.description, /pottery/i);
  assert.match(en.description, /15s/);
  assert.match(en.description, /480p/);
  assert.match(en.description, /1080p/);
  assert.match(en.intro, /native sound/i);
  assert.match(en.intro, /reference images/i);
  assert.match(zh.description, /排球/);
  assert.match(zh.description, /陶艺/);
  assert.match(zh.description, /15 秒/);
  assert.match(zh.intro, /原生声音/);
  assert.match(zh.intro, /参考图/);
  for (const sample of seedanceComparisons) {
    assert.equal(sample.duration, 15);
    assert.equal(sample.aspectRatio, "16:9");
    assert.equal(sample.resolution, "720p");
    assert.equal(sample.hasAudio, true);
    const video = sample.videos.find((item) => item.model === "2.5");
    assert.ok(video);
    assert.match(video.src, /seedance-2\.5\.mp4$/);
    assert.match(video.poster, /seedance-2\.5\.jpg$/);
    assert.equal(serumPattern.test(`${sample.prompt}\n${video.src}\n${video.poster}`), false);
  }
  for (const locale of ["en", "zh-CN"] as const) {
    const metadata =
      model.meta({
        location: { pathname: getLocalizedPath("/seedance-2-5", locale) },
      } as Parameters<typeof model.meta>[0]) ?? [];
    assert.ok(
      metadata.some((entry) => "title" in entry && entry.title === getSeedance25Copy(locale).title),
    );
    assert.ok(
      metadata.some(
        (entry) =>
          "name" in entry &&
          entry.name === "description" &&
          entry.content === getSeedance25Copy(locale).description,
      ),
    );
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
