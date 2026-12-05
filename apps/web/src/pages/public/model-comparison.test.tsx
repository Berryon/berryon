import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { GPT_VS_NANO_OG_SRC, gptVsNanoBriefs } from "../../../marketing/data/gpt-vs-nano-proofs";
import { marketingAssets, marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import ModelComparisonPage, { meta } from "./model-comparison";

const proofOrder = [
  "watch-gpt.webp",
  "watch-nano.webp",
  "gallery-gpt.webp",
  "gallery-nano.webp",
  "harbor-gpt.webp",
  "harbor-nano.webp",
];

test("comparison leads with paired stills before the jobs table", () => {
  for (const pathname of ["/gpt-image-2-vs-nano-banana-2", "/zh-CN/gpt-image-2-vs-nano-banana-2"]) {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [pathname] },
        createElement(ModelComparisonPage),
      ),
    );
    const proofsAt = html.indexOf('data-testid="comparison-proofs"');
    const tableAt = html.indexOf('data-testid="model-comparison-table"');
    const faqAt = html.indexOf('data-testid="comparison-faq"');
    assert.ok(proofsAt >= 0 && tableAt > proofsAt && faqAt > tableAt);
    const proofs = html.slice(proofsAt, tableAt);
    let cursor = 0;
    for (const name of proofOrder) {
      const at = proofs.indexOf(name, cursor);
      assert.ok(at > cursor, `${pathname} ${name}`);
      cursor = at;
    }
    assert.equal((proofs.match(/<img\b/g) ?? []).length, 6);
    for (const brief of gptVsNanoBriefs) {
      for (const still of [brief.gpt, brief.nano]) {
        const url = marketingAssetUrl(still.src);
        const asset = marketingAssets[still.src];
        assert.ok(asset);
        assert.equal(asset.contentType, "image/webp");
        assert.equal(asset.width, still.width);
        assert.equal(asset.height, still.height);
        assert.equal(url, asset.url);
        const image = proofs.match(/<img\b[^>]*>/g)?.find((tag) => tag.includes(`src="${url}"`));
        assert.ok(image, still.src);
        assert.match(image, new RegExp(`width="${still.width}"`));
        assert.match(image, new RegExp(`height="${still.height}"`));
        assert.match(image, /alt="[^"]+"/);
        assert.match(proofs, new RegExp(still.taskId));
      }
    }
    assert.match(proofs, /2026-10-20/);
    assert.match(html, /href="\/gpt-image-2"|href="\/zh-CN\/gpt-image-2"/);
    assert.match(html, /href="\/nano-banana-2"|href="\/zh-CN\/nano-banana-2"/);
    assert.equal(html.includes("home-capabilities/compare-"), false);
    assert.equal(html.includes("canvas-agent-v3"), false);
    assert.doesNotMatch(html, /serum|yuzu|柚子|精华/i);
    assert.match(html, /No invented latency, Elo, or win rates|不编延迟、Elo 或胜率/);
    assert.doesNotMatch(html, /Elo\s*\d|win rate of \d|\d+\s*ms/i);
  }
});

test("branded stills stay on the gallery pair only", () => {
  const branded = gptVsNanoBriefs.filter((brief) => brief.branded);
  assert.deepEqual(
    branded.map((brief) => brief.id),
    ["gallery"],
  );
  assert.equal(gptVsNanoBriefs.length, 3);
  for (const brief of gptVsNanoBriefs) {
    if (brief.id === "gallery") {
      assert.match(brief.prompt, /berryon\.ai/);
    } else {
      assert.doesNotMatch(brief.prompt, /berryon\.ai/);
    }
    assert.doesNotMatch(brief.prompt, /serum|yuzu|perfume/i);
  }
  for (const pathname of ["/gpt-image-2-vs-nano-banana-2", "/zh-CN/gpt-image-2-vs-nano-banana-2"]) {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [pathname] },
        createElement(ModelComparisonPage),
      ),
    );
    for (const id of ["watch", "gallery", "harbor"] as const) {
      const section = html.match(
        new RegExp(`<article[^>]*data-pair="${id}"[^>]*>([\\s\\S]*?)</article>`),
      )?.[1];
      assert.ok(section, id);
      if (id === "gallery") {
        assert.match(section, /berryon\.ai(?!\/)/);
      } else {
        assert.doesNotMatch(section, /berryon\.ai(?!\/)/);
      }
    }
  }
  const publicDir = path.resolve(
    import.meta.dirname,
    "../../../public/gpt-image-2-vs-nano-banana-2",
  );
  for (const name of [...proofOrder, "og.webp"]) {
    assert.equal(existsSync(path.join(publicDir, name)), false, name);
  }
});

test("comparison titles stay searchable and the social image is comparison-specific", () => {
  const cases = [
    {
      pathname: "/gpt-image-2-vs-nano-banana-2",
      h1: "GPT Image 2 vs Nano Banana 2",
      title: "GPT Image 2 vs Nano Banana 2 | Berryon",
    },
    {
      pathname: "/zh-CN/gpt-image-2-vs-nano-banana-2",
      h1: "GPT Image 2 vs 香蕉2",
      title: "GPT Image 2 vs 香蕉2 | Berryon",
    },
  ];
  for (const item of cases) {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [item.pathname] },
        createElement(ModelComparisonPage),
      ),
    );
    assert.match(html, new RegExp(`<h1[^>]*>${item.h1}</h1>`));
    assert.match(html, /GPT Image 2/);
    const metadata = meta({ location: { pathname: item.pathname } } as Parameters<typeof meta>[0]);
    assert.ok(metadata?.some((entry) => "title" in entry && entry.title === item.title));
    const image = metadata?.find(
      (entry) => "property" in entry && entry.property === "og:image" && "content" in entry,
    );
    assert.equal(
      image && "content" in image ? image.content : undefined,
      marketingAssetUrl(GPT_VS_NANO_OG_SRC),
    );
    assert.equal(
      metadata?.some(
        (entry) =>
          "content" in entry &&
          typeof entry.content === "string" &&
          entry.content.includes("canvas-agent-v3"),
      ),
      false,
    );
  }
});
