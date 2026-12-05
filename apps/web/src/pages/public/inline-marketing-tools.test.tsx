import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { StyleCollectionLink } from "@/components/public/style-collection-link";
import {
  getPromptsBySlugs,
  getToolPageBySlug,
  getToolPageStandardSections,
} from "../../../marketing/data";
import {
  characterSheetProofAssets,
  getCharacterSheetProofCopy,
} from "../../../marketing/data/character-sheet-proof";
import {
  getInternalToolPrompts,
  isFixedStyleMarketingTool,
} from "../../../marketing/data/internal-tool-prompts";
import { componentCopy } from "../../../marketing/data/locales/components";
import {
  resolveToolPageFaqCopy,
  toolPageSectionsCopy,
} from "../../../marketing/data/locales/tool-page-sections";
import { getLogoStylePrompts } from "../../../marketing/data/logo-styles";
import { styleCollection } from "../../../marketing/data/style-collection";
import { getToolCategory } from "../../../marketing/data/tool-categories";
import {
  getToolPageExampleSection,
  getToolPageGallerySection,
} from "../../../marketing/data/tool-page-examples";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { createToolPageJsonLd } from "../../../marketing/lib/tool-page-json-ld";
import { publicPrerenderPaths } from "../../../public-routes";
import * as ageFilter from "./ai-age-filter";
import * as cyanotype from "./ai-cyanotype-generator";
import * as etching from "./ai-etching-generator";
import * as linocut from "./ai-linocut-generator";
import * as logo from "./ai-logo-generator";
import * as risograph from "./ai-risograph-generator";
import * as silkscreen from "./ai-silkscreen-generator";
import * as stipple from "./ai-stipple-generator";
import * as vintagePoster from "./ai-vintage-poster-maker";
import * as watermark from "./ai-watermark-remover";
import * as woodcut from "./ai-woodcut-generator";
import * as character from "./character-sheet-generator";
import * as collage from "./cut-paper-collage-maker";
import * as designStyle from "./design-style";

const routes = [
  ["ai-age-filter", ageFilter],
  ["ai-dreamcore-generator", designStyle],
  ["ai-fauvism-generator", designStyle],
  ["ai-character-sheet-generator", character],
  ["ai-vintage-poster-maker", vintagePoster],
  ["ai-risograph-generator", risograph],
  ["ai-cyanotype-generator", cyanotype],
  ["ai-stipple-generator", stipple],
  ["ai-woodcut-generator", woodcut],
  ["ai-etching-generator", etching],
  ["ai-linocut-generator", linocut],
  ["ai-silkscreen-generator", silkscreen],
  ["ai-logo-generator", logo],
  ["cut-paper-collage-maker", collage],
  ["ai-watermark-remover", watermark],
] as const;

function escapeText(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

function includesText(html: string, value: string, context: string) {
  assert.ok(html.includes(escapeText(value)), `${context}: missing ${value}`);
}

function excludesText(html: string, value: string, context: string) {
  assert.equal(
    html.includes(value) || html.includes(escapeText(value)),
    false,
    `${context}: leaked ${value}`,
  );
}

test("all inline routes preserve the complete marketing page in all four locales", () => {
  for (const [slug, route] of routes) {
    for (const locale of MARKETING_LOCALES) {
      const context = `${locale}/${slug}`;
      const page = getToolPageBySlug(slug, locale);
      assert.ok(page, context);
      const pathname = getLocalizedPath(page.route, locale);
      assert.ok(publicPrerenderPaths.includes(pathname), context);
      const html = renderToStaticMarkup(
        createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(route.default)),
      );
      assert.equal(route.handle.indexable, true, context);
      const meta = route.meta({ location: { pathname } } as Parameters<typeof route.meta>[0]);
      assert.ok(meta, context);
      assert.ok(
        meta.some((entry) => "title" in entry && entry.title === page.seo.title),
        context,
      );
      assert.ok(
        meta.some(
          (entry) =>
            "name" in entry &&
            entry.name === "description" &&
            entry.content === page.seo.description,
        ),
        context,
      );
      assert.equal((html.match(/<h1\b/g) ?? []).length, 1, context);
      if (isFixedStyleMarketingTool(slug) || slug === "ai-character-sheet-generator") {
        assert.ok(html.includes('data-testid="marketing-tool-credit-estimate"'), context);
        includesText(
          html,
          componentCopy[locale].marketingToolRunner.runSettings.creditsEstimate,
          context,
        );
      }
      for (const value of [
        page.title,
        page.description,
        resolveToolPageFaqCopy(locale, page).title,
        resolveToolPageFaqCopy(locale, page).body,
      ])
        includesText(html, value, context);
      const standard = getToolPageStandardSections(slug, locale);
      for (const id of [
        "marketing-tool-runner",
        "marketing-tool-history",
        ...(standard.useCases.length ? ["tool-standard-sections"] : []),
        ...(standard.limits.length ? ["tool-result-boundaries"] : []),
        "faq-block",
        "related-tools",
      ])
        assert.ok(html.includes(`data-testid="${id}"`), `${context}: ${id}`);

      if (styleCollection.some((style) => style.route === page.route)) {
        const collection =
          getToolCategory(page.route) === "design" ? "/tools?category=design" : "/styles";
        assert.ok(
          html.includes(`href="${getLocalizedPath(collection, locale)}"`),
          `${context}: return to collection`,
        );
      }

      for (const item of [...standard.useCases, ...standard.steps, ...standard.limits]) {
        includesText(html, item.title, context);
        includesText(html, item.body, context);
      }
      for (const faq of page.faqs) {
        includesText(html, faq.question, context);
        includesText(html, faq.answer, context);
      }
      for (const relatedSlug of page.relatedTools) {
        const related = getToolPageBySlug(relatedSlug, locale);
        assert.ok(related, context);
        includesText(html, related.title, context);
        assert.ok(html.includes(`href="${getLocalizedPath(related.route, locale)}"`), context);
      }
      const example = getToolPageExampleSection(slug, locale);
      const gallery = getToolPageGallerySection(slug, locale);
      for (const section of [example, gallery]) {
        if (!section) continue;
        includesText(html, section.title, context);
        includesText(html, section.body, context);
        for (const item of section.examples)
          for (const value of Object.values(item)) includesText(html, value, context);
      }
      if (slug === "ai-character-sheet-generator") {
        const hero = html.match(/data-testid="character-sheet-hero"[\s\S]*?<\/section>/)?.[0];
        assert.ok(hero, context);
        const ranger = gallery?.examples.find(
          (item) => item.src === characterSheetProofAssets.sheetSrc,
        );
        const proof = getCharacterSheetProofCopy(locale);
        assert.ok(ranger, context);
        for (const value of Object.values(ranger)) includesText(hero, value, context);
        includesText(hero, proof.sourceAlt, context);
        includesText(hero, proof.sourceLabel, context);
        includesText(hero, proof.sheetLabel, context);
        includesText(html, proof.turnaroundTitle, context);
        const sourceAt = hero.indexOf(characterSheetProofAssets.sourceSrc);
        const sheetAt = hero.indexOf(characterSheetProofAssets.sheetSrc);
        assert.ok(sourceAt >= 0 && sheetAt > sourceAt, context);
        const heroAt = html.indexOf('data-testid="character-sheet-hero"');
        const galleryAt = html.indexOf('data-testid="tool-example-gallery"');
        const runnerAt = html.indexOf('data-testid="marketing-tool-runner"');
        assert.ok(heroAt >= 0 && galleryAt > heroAt && runnerAt > galleryAt, context);
        assert.equal(gallery?.examples.length, 6, context);
        for (const id of ["tool-standard-sections", "tool-result-boundaries", "faq-block"]) {
          const block = html.match(new RegExp(`data-testid="${id}"[\\s\\S]*?<\\/section>`))?.[0];
          assert.ok(block, context);
          assert.equal(/<details\b[^>]*\sopen(?:=|\s|>)/.test(block), false, `${context}: ${id}`);
        }
        if (locale !== "en") {
          const englishPage = getToolPageBySlug(slug, "en");
          const englishGallery = getToolPageGallerySection(slug, "en");
          const englishStandard = getToolPageStandardSections(slug, "en");
          assert.ok(englishPage && englishGallery, context);
          const englishProof = getCharacterSheetProofCopy("en");
          const englishCopy = [
            englishPage.title,
            englishPage.description,
            englishProof.caption,
            englishProof.sourceAlt,
            englishProof.sourceLabel,
            englishProof.sheetLabel,
            englishProof.turnaroundTitle,
            englishGallery.title,
            englishGallery.body,
            toolPageSectionsCopy.en.useCasesTitle,
            toolPageSectionsCopy.en.stepsTitle,
            toolPageSectionsCopy.en.limitsTitle,
            resolveToolPageFaqCopy("en", englishPage).title,
            resolveToolPageFaqCopy("en", englishPage).body,
            ...englishGallery.examples.flatMap((item) => [
              item.alt,
              item.title,
              item.structure,
              item.note,
            ]),
            ...englishPage.faqs.flatMap((faq) => [faq.question, faq.answer]),
            ...[
              ...englishStandard.useCases,
              ...englishStandard.steps,
              ...englishStandard.limits,
            ].flatMap((item) => [item.title, item.body]),
          ];
          for (const value of englishCopy) excludesText(html, value, context);
        }
      }
      if (
        [
          "ai-vintage-poster-maker",
          "ai-risograph-generator",
          "ai-cyanotype-generator",
          "ai-stipple-generator",
          "ai-woodcut-generator",
          "ai-etching-generator",
          "ai-linocut-generator",
          "ai-silkscreen-generator",
        ].includes(slug)
      ) {
        const heroTestId = (
          {
            "ai-vintage-poster-maker": "vintage-poster-hero",
            "ai-risograph-generator": "risograph-hero",
            "ai-cyanotype-generator": "cyanotype-hero",
            "ai-stipple-generator": "stipple-hero",
            "ai-woodcut-generator": "woodcut-hero",
            "ai-etching-generator": "etching-hero",
            "ai-linocut-generator": "linocut-hero",
            "ai-silkscreen-generator": "silkscreen-hero",
          } as Record<string, string>
        )[slug];
        const hero = html.match(
          new RegExp(`data-testid="${heroTestId}"[\\s\\S]*?<\\/section>`),
        )?.[0];
        assert.ok(hero, context);
        const firstExample = example?.examples[0];
        assert.ok(firstExample, context);
        for (const value of [
          firstExample.beforeSrc,
          firstExample.beforeAlt,
          firstExample.afterSrc,
          firstExample.afterAlt,
        ])
          includesText(hero, value, context);
        assert.ok(
          html.indexOf(`data-testid="${heroTestId}"`) <
            html.indexOf('data-testid="marketing-tool-runner"'),
          `${context}: effect preview must come before the prompt editor`,
        );
      }

      const internalPrompts = getInternalToolPrompts(slug);
      let prompts = getPromptsBySlugs(page.promptPresetIds);
      if (slug === "ai-logo-generator") prompts = getLogoStylePrompts(locale);
      else if (internalPrompts.length) prompts = internalPrompts;
      const uploadOnly = slug === "ai-character-sheet-generator" || isFixedStyleMarketingTool(slug);
      const hasSeparateHero = slug !== "ai-dreamcore-generator" && slug !== "ai-fauvism-generator";
      if (uploadOnly && hasSeparateHero) {
        for (const [href, colors] of [
          ["#marketing-tool-runner", ["bg-primary", "text-primary-foreground", "hover:bg-black"]],
          [`#${slug}-examples`, ["bg-black/6", "text-foreground", "hover:bg-black/10"]],
        ] as const) {
          const anchor = html.match(new RegExp(`<a\\b[^>]*href="${href}"[^>]*>`))?.[0];
          assert.ok(anchor, `${context}: hero CTA ${href}`);
          const classes = new Set(anchor.match(/class="([^"]*)"/)?.[1].split(" "));
          for (const token of [
            "rounded-full",
            "font-medium",
            "h-11",
            "px-5",
            "py-0",
            "border-0",
            "text-sm",
            ...colors,
          ]) {
            assert.ok(classes.has(token), `${context}: CTA missing ${token}`);
          }
          for (const token of [
            "rounded-xl",
            "font-semibold",
            "h-12",
            "h-10",
            "px-7",
            "px-4",
            "py-2",
            "border-input",
            "bg-card",
            "hover:bg-accent",
          ]) {
            assert.ok(!classes.has(token), `${context}: CTA retained ${token}`);
          }
        }
      }
      if (uploadOnly || slug === "ai-watermark-remover") {
        assert.ok(!html.includes(`id="${slug}-prompt"`), context);
        assert.ok(html.includes('type="file"'), context);
      } else if (slug === "ai-logo-generator") {
        assert.ok(html.includes('data-testid="logo-generator-hero"'), context);
        assert.ok(html.includes('data-testid="logo-generator-examples"'), context);
        assert.equal((html.match(/aria-pressed="(?:true|false)"/g) ?? []).length, 8, context);
        assert.ok(html.includes(`id="${slug}-model"`), context);
        for (const prompt of prompts) includesText(html, prompt.title, context);
      } else if (slug === "ai-age-filter") {
        assert.ok(html.includes('data-testid="age-filter-hero"'), context);
        assert.ok(html.includes(`id="${slug}-prompt"`), context);
        assert.ok(!html.includes(`id="${slug}-preset"`), context);
        assert.ok(html.includes('type="file"'), context);
        for (const src of [
          "/ai-age-filter/portrait-source.webp",
          "/ai-age-filter/portrait-younger.webp",
          "/ai-age-filter/portrait-older.webp",
          "/ai-age-filter/second-source.webp",
          "/ai-age-filter/second-older.webp",
        ])
          includesText(html, src, context);
        assert.ok(
          html.indexOf('data-testid="age-filter-hero"') <
            html.indexOf('data-testid="marketing-tool-runner"'),
          context,
        );
      } else {
        // The preset control is the shared Radix select: the server-rendered trigger
        // carries the selected prompt, while the option list mounts in the client popup.
        assert.ok(html.includes(`id="${slug}-preset"`), context);
        assert.ok(html.includes('role="combobox"'), context);
        assert.ok(prompts.length > 0, context);
        includesText(html, prompts[0].title, context);
        includesText(
          html,
          componentCopy[locale].marketingToolRunner.runSettings.creditsSuffix,
          context,
        );
      }
      const structuredPrompts =
        slug === "ai-logo-generator" || uploadOnly || internalPrompts.length ? [] : prompts;
      const scripts = [
        ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
      ];
      assert.equal(scripts.length, 1, context);
      const jsonLd = JSON.parse(scripts[0][1]);
      assert.deepEqual(
        jsonLd,
        createToolPageJsonLd({
          locale,
          page,
          prompts: structuredPrompts,
          structuredDataMode: uploadOnly || internalPrompts.length ? "operation" : "prompt",
          usesInlineToolRunner: true,
        }),
        context,
      );
      assert.deepEqual(
        jsonLd.map((item: Record<string, unknown>) => item["@type"]),
        [
          "FAQPage",
          "BreadcrumbList",
          "WebPage",
          "HowTo",
          ...(slug === "ai-dreamcore-generator" ? Array(4).fill("VideoObject") : []),
          ...(structuredPrompts.length ? ["ItemList"] : []),
        ],
        context,
      );
      if (structuredPrompts.length) {
        const itemList = jsonLd[4] as {
          itemListElement?: Array<{ item?: { text?: unknown } }>;
        };
        assert.ok(Array.isArray(itemList.itemListElement), context);
        assert.equal(itemList.itemListElement.length, structuredPrompts.length, context);
        structuredPrompts.forEach((prompt, index) => {
          assert.equal(itemList.itemListElement?.[index]?.item?.text, prompt.prompt, context);
        });
      }
    }
  }
});

test("vintage poster return link opens the design directory in every locale", () => {
  for (const locale of MARKETING_LOCALES) {
    const html = renderToStaticMarkup(
      createElement(StyleCollectionLink, { locale, route: "/ai-vintage-poster-maker" }),
    );
    assert.equal((html.match(/<a\b/g) ?? []).length, 1);
    assert.ok(html.includes(`href="${getLocalizedPath("/tools?category=design", locale)}"`));
  }
});
