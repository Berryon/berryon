#!/usr/bin/env npx tsx
// Validate static artifacts after `pnpm --filter @repo/web build`.
import fs from "node:fs";
import path from "node:path";
import { BERRYON_SUBSCRIPTION_PLANS, CREDIT_PACKAGES } from "@repo/shared";
import { browserImageToolPages } from "../apps/web/marketing/data/browser-image-tools";
import {
  canvasGuide,
  REQUIRED_CANVAS_GUIDE_SECTION_IDS,
} from "../apps/web/marketing/data/canvas-guide";
import { canvasGuideEn as englishCanvasGuide } from "../apps/web/marketing/data/canvas-guide.en";
import { cartoonStylePages } from "../apps/web/marketing/data/cartoon-style-pages";
import { getLegalDocument, legalDocuments } from "../apps/web/marketing/data/legal";
import { briaAdDelayerCopy } from "../apps/web/marketing/data/locales/bria-ad-delayer";
import { componentCopy } from "../apps/web/marketing/data/locales/components";
import { enGptImage2VsNanoBanana2Copy } from "../apps/web/marketing/data/locales/gpt-image-2-vs-nano-banana-2.en";
import { homeCapabilitiesCopy } from "../apps/web/marketing/data/locales/home-capabilities";
import {
  enImageLayerSeparatorCopy,
  enSeedreamLayerizeCopy,
} from "../apps/web/marketing/data/locales/layerize.en";
import { pageCopy } from "../apps/web/marketing/data/locales/pages";
import {
  resolveToolPageFaqCopy,
  toolPageSectionsCopy,
} from "../apps/web/marketing/data/locales/tool-page-sections";
import { uglyStylePageCopy } from "../apps/web/marketing/data/locales/ugly-style";
import { getModelPageBySlug, modelPages } from "../apps/web/marketing/data/models";
import { getPromptSourceCategoryGroups, prompts } from "../apps/web/marketing/data/prompts";
import { getHomeDiscoveryTools } from "../apps/web/marketing/data/tool-discovery";
import {
  getToolPageExampleSection,
  getToolPageGallerySection,
} from "../apps/web/marketing/data/tool-page-examples";
import { getToolPageStandardSections } from "../apps/web/marketing/data/tool-page-standard-sections";
import { getToolPageBySlug, toolPages } from "../apps/web/marketing/data/tools";
import {
  getLocaleFromPath,
  getLocalizedPath,
  isEnglishOnlyToolPath,
  MARKETING_LOCALES,
  type MarketingLocale,
} from "../apps/web/marketing/lib/i18n";
import { marketingAssetUrl } from "../apps/web/marketing/lib/marketing-assets";
import { publicNoindexPaths, publicPrerenderPaths } from "../apps/web/public-routes";
import { publicMessages } from "../apps/web/src/locales/en/public";
import { checkMarketingAssets } from "./check-marketing-assets";
import { checkPublicGeneratorContracts } from "./check-public-generators";
import { localProcessingHint } from "./domain-artifact-local-hint";

const root = process.cwd();
function read(relativePath: string): string {
  const fullPath = path.join(root, relativePath);
  if (!fs.existsSync(fullPath))
    throw new Error(`${relativePath} is missing. Run the relevant package build first.`);
  return fs.readFileSync(fullPath, "utf8");
}
function expect(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}
function expectText(relativePath: string, needle: string): void {
  expect(read(relativePath).includes(needle), `${relativePath} is missing ${needle}`);
}
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}
function expectCopy(html: string, values: readonly string[], context: string): void {
  const text = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "").replace(/<[^>]*>/g, "");
  for (const value of values) {
    expect(text.includes(escapeHtml(value)), `${context}: missing visible copy ${value}`);
  }
}
function sectionHtml(html: string, testId: string): string {
  const section = html.match(
    new RegExp(`<section\\b[^>]*data-testid="${testId}"[^>]*>([\\s\\S]*?)</section>`),
  )?.[1];
  expect(Boolean(section), `missing static section ${testId}`);
  return section ?? "";
}
function expectImage(html: string, src: string, context: string, alt?: string): void {
  const images = html.match(/<img\b[^>]*>/g) ?? [];
  expect(
    images.some(
      (img) =>
        img.includes(`src="${escapeHtml(marketingAssetUrl(src))}"`) &&
        (alt === undefined || img.includes(`alt="${escapeHtml(alt)}"`)),
    ),
    `${context}: missing image ${src}`,
  );
}
function expectRelated(html: string, slugs: readonly string[], locale: MarketingLocale): void {
  const section = sectionHtml(html, "related-tools");
  expectCopy(
    section,
    Object.values(componentCopy[locale].relatedTools),
    `${locale}: related header`,
  );
  const links = [...section.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)];
  expect(links.length === slugs.length, `${locale}: related link count`);
  for (const [index, slug] of slugs.entries()) {
    const tool = getToolPageBySlug(slug, locale);
    if (!tool) throw new Error(`missing related tool ${slug}`);
    expect(
      links[index][1] === escapeHtml(getLocalizedPath(tool.route, locale)),
      `${locale}: related href ${slug}`,
    );
    const copy = [tool.title, tool.description, tool.primaryKeyword];
    expectCopy(links[index][2], [...copy, componentCopy[locale].relatedTools.openRoute], slug);
  }
}
function checkToolContent(): void {
  for (const locale of MARKETING_LOCALES) {
    for (const slug of [...toolPages.map((page) => page.slug), "clumsy-scribble-generator"]) {
      const route = getLocalizedPath(`/${slug}`, locale);
      const html = read(`apps/web/build/client${route}/index.html`);
      // Serialized route data and JSON-LD cannot substitute for visible static content.
      const body = html
        .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
        .match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
      if (!body) throw new Error(`${route}: missing static main`);
      if (slug === "photo-to-cartoon") {
        const hub = sectionHtml(body, "cartoon-style-hub");
        expect(
          hub.match(/<a\b/g)?.length === cartoonStylePages.length,
          `${route}: style link count`,
        );
        for (const page of cartoonStylePages) {
          expect(
            hub.includes(`href="${getLocalizedPath(page.route, locale)}"`),
            `${route}: missing ${page.slug}`,
          );
          expectCopy(hub, [page.copy[locale].title], route);
          expectImage(hub, page.examples[0].afterSrc, route);
        }
        continue;
      }
      if (slug === "clumsy-scribble-generator") {
        const copy = uglyStylePageCopy[locale];
        expect(
          body.match(/data-testid="image-comparison-fallback"/g)?.length === 4 &&
            body.match(/data-testid="clumsy-scribble-example-slider"/g)?.length === 3 &&
            body.includes('id="clumsy-scribble-examples"') &&
            body.includes('id="marketing-tool-runner"'),
          `${route}: missing four SSR comparisons, three examples, or runner anchors`,
        );
        const examples = sectionHtml(body, "clumsy-scribble-examples");
        expect(examples.match(/<article\b/g)?.length === 3, `${route}: example card count`);
        for (const suffix of ["couple", "objects", "plant"]) {
          expectImage(examples, `/ugly-style/source-${suffix}.webp`, route);
          expectImage(examples, `/ugly-style/ugly-doodle-${suffix}.webp`, route);
        }
        expectCopy(body, [copy.badge, copy.title, copy.body, ...copy.chips], route);
        expectCopy(
          body,
          [copy.tryPrompt, copy.viewExamples, copy.runnerTitle, copy.runnerBody],
          route,
        );
        expectCopy(body, [copy.styleRule, copy.styleRuleBody, copy.result, copy.resultBody], route);
        expectCopy(body, [copy.howEyebrow, copy.howTitle, ...copy.steps.flat()], route);
        expectCopy(body, [copy.finalTitle, copy.finalBody], route);
        expectCopy(
          examples,
          [
            copy.examplesEyebrow,
            copy.examplesTitle,
            copy.examplesBody,
            copy.beforeLabel,
            copy.afterLabel,
            ...copy.examples.flatMap((item) => [item.title, item.note]),
          ],
          route,
        );
        const cards = body.match(/<article\b[^>]*>[\s\S]*?<\/article>/g) ?? [];
        for (const [question, answer] of copy.faqs) {
          const card = cards.find((item) => item.includes(escapeHtml(question)));
          expectCopy(card ?? "", [question, answer], `${route}: FAQ card`);
        }
        const cta = [...body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].find(
          (link) =>
            link[1].includes('href="#marketing-tool-runner"') &&
            link[1].includes("bg-background ") &&
            link[1].includes("text-foreground"),
        );
        expectCopy(cta?.[2] ?? "", [copy.tryPrompt], `${route}: light final CTA`);
        const schemas = [
          ...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
        ].flatMap((match) => JSON.parse(match[1]));
        const faq = schemas.find((schema) => schema["@type"] === "FAQPage");
        expect(faq?.mainEntity?.length === copy.faqs.length, `${route}: FAQ schema count`);
        for (const [index, [question, answer]] of copy.faqs.entries()) {
          expect(
            faq.mainEntity[index].name === question &&
              faq.mainEntity[index].acceptedAnswer.text === answer,
            `${route}: FAQ schema ${index}`,
          );
        }
        expectRelated(
          body,
          ["ai-background-remover", "ai-image-upscaler", "photo-to-comic"],
          locale,
        );
        continue;
      }
      const page = getToolPageBySlug(slug, locale);
      if (!page) throw new Error(`${route}: missing tool data`);
      const examples = getToolPageExampleSection(slug, locale);
      if (examples) {
        const customSection = {
          "ai-background-remover": "background-remover-examples",
          "ai-watermark-remover": "watermark-remover-hero",
        }[slug];
        const section = sectionHtml(body, customSection ?? "tool-example-sections");
        expectCopy(body, [examples.eyebrow], route);
        expectCopy(section, [examples.title, examples.body, examples.beforeLabel], route);
        expectCopy(section, [examples.afterLabel], route);
        for (const item of examples.examples) {
          const exampleBody =
            item.placement === "review" ? sectionHtml(body, "tool-result-boundaries") : section;
          expectImage(exampleBody, item.beforeSrc, route, item.beforeAlt);
          expectImage(exampleBody, item.afterSrc, route, item.afterAlt);
          expectCopy(exampleBody, [item.title, item.note], route);
        }
      }
      const gallery = getToolPageGallerySection(slug, locale);
      if (gallery) {
        const section = sectionHtml(body, "tool-example-gallery");
        expectCopy(section, [gallery.title, gallery.body], route);
        for (const item of gallery.examples) {
          expectImage(section, item.src, route, item.alt);
          expectCopy(section, [item.title, item.structure, item.note], route);
        }
      }
      const standard = getToolPageStandardSections(slug, locale);
      const copy = toolPageSectionsCopy[locale];
      expectCopy(body, [copy.steps, copy.stepsTitle], route);
      if (standard.useCases.length && slug !== "ai-character-sheet-generator") {
        expectCopy(body, [copy.useCases, copy.useCasesTitle], route);
      }
      if (standard.limits.length) {
        expectCopy(body, [copy.limits, copy.limitsTitle], route);
      }
      for (const item of [...standard.useCases, ...standard.steps, ...standard.limits]) {
        expectCopy(body, [item.title, item.body], route);
      }
      const faq = sectionHtml(body, "faq-block");
      // The page renders through resolveToolPageFaqCopy, so the check must accept a page's
      // own faqTitle/faqBody overrides instead of always expecting the shared default copy.
      const faqCopy = resolveToolPageFaqCopy(locale, page);
      expectCopy(faq, [componentCopy[locale].faq.eyebrow, faqCopy.title, faqCopy.body], route);
      const details = faq.match(/<details\b[^>]*>[\s\S]*?<\/details>/g) ?? [];
      expect(details.length === page.faqs.length, `${route}: FAQ count`);
      for (const [index, item] of page.faqs.entries()) {
        expectCopy(details[index], [item.question, item.answer], route);
      }
      expectRelated(body, page.relatedTools, locale);
    }
  }
}
function expectSameText(sourcePath: string, builtPath: string): void {
  const source = read(sourcePath).trim();
  const built = read(builtPath).trim();
  expect(built === source, `${builtPath} does not match ${sourcePath}`);
}
function parseRedirects(relativePath: string): string[][] {
  return read(relativePath)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.split(/\s+/));
}
function expectRedirect(
  relativePath: string,
  source: string,
  destination: string,
  status = "301",
): void {
  const found = parseRedirects(relativePath).some(
    ([actualSource, actualDestination, actualStatus]) =>
      actualSource === source && actualDestination === destination && actualStatus === status,
  );
  expect(found, `${relativePath} is missing ${source} -> ${destination} ${status}`);
}
function checkWebArtifacts(): void {
  const interFontPreload = /<link rel="preload" href="[^"]*\/assets\/inter-variable-[\w-]+\.woff2"/;
  expectSameText("apps/web/public/robots.txt", "apps/web/build/client/robots.txt");
  expectSameText("apps/web/public/_headers", "apps/web/build/client/_headers");
  expect(
    read("apps/web/build/client/_redirects").startsWith(
      read("apps/web/public/_redirects").trimEnd(),
    ),
    "missing source redirects",
  );
  checkMarketingAssets(root);
  for (const [from, to, status] of parseRedirects("apps/web/public/_redirects")) {
    expectText(
      "apps/web/build/client/_redirects.caddy",
      `redir ${from} ${to}{legacy_query} ${status}`,
    );
  }
  expectText("apps/web/build/client/robots.txt", "Sitemap: https://berryon.ai/sitemap-index.xml");
  expectText(
    "apps/web/build/client/sitemap-index.xml",
    "<loc>https://berryon.ai/sitemap-0.xml</loc>",
  );
  const sitemap = read("apps/web/build/client/sitemap-0.xml");
  const canonicalPaths = new Set(
    publicPrerenderPaths
      .filter((p) => !publicNoindexPaths.includes(p))
      .map((publicPath) => getLocalizedPath(publicPath, getLocaleFromPath(publicPath))),
  );
  const canonicalTitles = new Map<string, string>();
  for (const publicPath of publicPrerenderPaths) {
    const url = `https://berryon.ai${publicPath === "/" ? "" : publicPath}`;
    expect(
      sitemap.includes(`<loc>${url}</loc>`) === canonicalPaths.has(publicPath),
      `web sitemap must include only canonical paths: ${url}`,
    );
    const htmlPath = `apps/web/build/client${publicPath === "/" ? "" : publicPath}/index.html`;
    const html = read(htmlPath);
    if (publicNoindexPaths.includes(publicPath))
      expect(
        html.includes('name="robots" content="noindex,nofollow"'),
        `${publicPath}: must stay noindex`,
      );
    if (canonicalPaths.has(publicPath)) {
      const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
      expect(Boolean(title), `${publicPath} must prerender a document title`);
      const previous = canonicalTitles.get(title ?? "");
      expect(
        previous === undefined,
        `${publicPath} prerender title collides with ${previous}: ${title}`,
      );
      canonicalTitles.set(title ?? "", publicPath);
    }
    if (isEnglishOnlyToolPath(publicPath)) {
      const canonical = `https://berryon.ai${getLocalizedPath(publicPath, "en")}`;
      expect(
        html.includes('<html lang="en"') &&
          html.includes(`<link rel="canonical" href="${canonical}"`) &&
          !/rel="alternate" hrefLang="(?:zh-CN|ja|ko)"/.test(html),
        `${publicPath} must consolidate English-only content without claiming translations`,
      );
    }
    expect(
      /<html[^>]*class="marketing"/.test(html) && !interFontPreload.test(html),
      `${publicPath} must prerender the public theme without the app font preload`,
    );
    expect(
      html.includes('href="#main-content"') &&
        html.match(/\bid="main-content"/g)?.length === 1 &&
        /<main\b[^>]*\bid="main-content"[^>]*\btabindex="-1"/i.test(html),
      `${publicPath} must provide a keyboard-focusable main landmark for the skip link`,
    );
  }
  expect(
    sitemap.match(/<loc>/g)?.length === canonicalPaths.size,
    "web sitemap must contain every canonical public page exactly once",
  );
  expect(
    !sitemap.includes("https://berryon.ai/app"),
    "web sitemap must not include the noindex app shell",
  );
  expect(
    !sitemap.includes("/ja/guides/canvas") && !sitemap.includes("/ko/guides/canvas"),
    "web sitemap must not invent untranslated guide routes",
  );
  const homeHtml = read("apps/web/build/client/index.html");
  for (const locale of MARKETING_LOCALES) {
    const html = read(`apps/web/build/client/${locale === "en" ? "" : `${locale}/`}index.html`);
    const section = sectionHtml(html, "home-tool-discovery");
    const tools = getHomeDiscoveryTools(locale);
    expect(
      section.match(/data-testid="tool-discovery-card"/g)?.length === tools.length,
      `${locale} homepage must prerender every featured tool card`,
    );
    for (const tool of tools) {
      expectCopy(section, [tool.label, tool.body], `${locale} homepage ${tool.href}`);
      expect(
        section.includes(`href="${getLocalizedPath(tool.href, locale)}"`),
        `${locale} homepage is missing the localized ${tool.href} link`,
      );
    }
    expect(
      section.includes(`href="${getLocalizedPath("/tools", locale)}"`),
      `${locale} homepage must link to the complete tool directory`,
    );
  }
  expect(
    homeHtml.includes(`>${pageCopy.en.home.hero.proofTitle}</h1>`) &&
      homeHtml.includes('<link rel="canonical" href="https://berryon.ai"') &&
      homeHtml.includes('data-testid="home-hero-canvas-stage"') &&
      homeHtml.includes('data-testid="home-studio-stage"') &&
      homeHtml.match(/data-canvas-showcase="/g)?.length === 6 &&
      homeHtml.includes('data-testid="home-model-marquee"') &&
      homeCapabilitiesCopy.en.sections.every((section) =>
        homeHtml.includes(`data-testid="home-capability-${section.id}"`),
      ) &&
      homeHtml.includes('"@type":"Organization"') &&
      homeHtml.includes('"@type":"WebSite"') &&
      homeHtml.includes('"@type":"FAQPage"') &&
      homeHtml.includes('href="/app"') &&
      homeHtml.includes('href="/app?intent=') &&
      !homeHtml.includes('name="robots" content="noindex,nofollow"'),
    "homepage prerender must contain its hero canvas stage, showcases, tools, capabilities, app launches, and structured data",
  );
  const fallback = read("apps/web/build/client/__spa-fallback.html");
  expect(
    /<html[^>]*class="dark"/.test(fallback) &&
      interFontPreload.test(fallback) &&
      fallback.includes('name="robots" content="noindex,nofollow"'),
    "SPA fallback must preserve the app's dark theme, font preload, and noindex directive",
  );
  expect(
    !read("apps/web/build/client/_headers").includes("X-Robots-Tag: noindex, nofollow"),
    "web headers must not globally noindex public pages",
  );
  const publicPrerenders = [
    ...toolPages.map(({ slug, title }) => ({
      heading:
        slug === "photo-to-cartoon" ? "Choose the kind of cartoon you actually want." : title,
      slug,
    })),
    ...cartoonStylePages.map((page) => ({
      heading: page.copy.en.title,
      slug: page.slug,
    })),
    {
      heading: uglyStylePageCopy.en.title,
      slug: "clumsy-scribble-generator",
    },
  ];
  for (const page of publicPrerenders) {
    const html = read(`apps/web/build/client/${page.slug}/index.html`);
    expect(
      html.includes(`>${escapeHtml(page.heading)}</h1>`),
      `${page.slug} prerender must contain its primary heading`,
    );
    expect(
      html.includes(`<link rel="canonical" href="https://berryon.ai/${page.slug}"`),
      `${page.slug} prerender must contain its apex canonical`,
    );
    expect(
      html.includes('name="robots" content="noindex,nofollow"') ===
        (page.slug === "photo-to-cartoon"),
      `${page.slug} noindex must be limited to the thin cartoon hub`,
    );
    expect(
      html.match(/<title>/g)?.length === 1 && html.match(/name="description"/g)?.length === 1,
      `${page.slug} prerender must contain one title and one description`,
    );
    expect(
      html.includes('name="twitter:card" content="summary_large_image"'),
      `${page.slug} prerender must contain social preview metadata`,
    );
  }
  const requiredIndexableLanders = [
    { localeNeedle: "蓝晒", needle: "Cyanotype Generator", slug: "ai-cyanotype-generator" },
    { localeNeedle: "点绘", needle: "AI Stipple Generator", slug: "ai-stipple-generator" },
    { localeNeedle: "木刻", needle: "AI Woodcut Generator", slug: "ai-woodcut-generator" },
    { localeNeedle: "蚀刻", needle: "AI Etching Generator", slug: "ai-etching-generator" },
    { localeNeedle: "橡胶版画", needle: "AI Linocut Generator", slug: "ai-linocut-generator" },
    {
      localeNeedle: "丝网印刷",
      needle: "AI Silkscreen Generator",
      slug: "ai-silkscreen-generator",
    },
    { localeNeedle: "Risograph", needle: "AI Risograph Generator", slug: "ai-risograph-generator" },
    { localeNeedle: "照片转插画", needle: "Photo to Illustration", slug: "photo-to-illustration" },
    { localeNeedle: "照片转油画", needle: "Photo to Oil Painting", slug: "photo-to-oil-painting" },
    { localeNeedle: "黏土", needle: "AI Claymation Filter", slug: "ai-claymation-filter" },
  ] as const;
  for (const page of requiredIndexableLanders) {
    const html = read(`apps/web/build/client/${page.slug}/index.html`);
    const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    expect(
      title.includes(page.needle),
      `${page.slug} prerender must contain a distinct ${page.needle} title, got ${title}`,
    );
    const zhHtml = read(`apps/web/build/client/zh-CN/${page.slug}/index.html`);
    const zhTitle = zhHtml.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    expect(
      zhTitle.includes(page.localeNeedle),
      `zh-CN/${page.slug} prerender must contain ${page.localeNeedle}, got ${zhTitle}`,
    );
  }
  checkToolContent();
  for (const page of browserImageToolPages) {
    const slug = page.route.slice(1);
    const html = read(`apps/web/build/client/${slug}/index.html`);
    expect(
      html.includes(`>${page.title}</h1>`),
      `${slug} prerender must contain its primary heading`,
    );
    expect(
      html.includes(`<link rel="canonical" href="https://berryon.ai${page.route}"`),
      `${slug} prerender must contain its apex canonical`,
    );
    expect(
      !html.includes('name="robots" content="noindex,nofollow"'),
      `${slug} prerender must not inherit the SPA noindex meta`,
    );
    expect(
      html.match(/<title>/g)?.length === 1 && html.match(/name="description"/g)?.length === 1,
      `${slug} prerender must contain one title and one description`,
    );
    const localHint = localProcessingHint(page);
    const localHtml =
      page.id === "webp-to-jpg" ? sectionHtml(html, "browser-image-tool-workbench") : html;
    expectCopy(localHtml, [localHint], `${slug}: local processing must be visible`);
  }
  const imageToolsHtml = read("apps/web/build/client/image-tools/index.html");
  expect(
    imageToolsHtml.includes(`>${pageCopy.en.imageTools.title}</h1>`),
    "image-tools prerender must contain its primary heading",
  );
  expect(
    imageToolsHtml.includes('<link rel="canonical" href="https://berryon.ai/image-tools"'),
    "image-tools prerender must contain its apex canonical",
  );
  expect(
    !imageToolsHtml.includes('name="robots" content="noindex,nofollow"'),
    "image-tools prerender must not inherit the SPA noindex meta",
  );
  expect(
    imageToolsHtml.match(/<title>/g)?.length === 1 &&
      imageToolsHtml.match(/name="description"/g)?.length === 1,
    "image-tools prerender must contain one title and one description",
  );
  for (const slug of ["privacy", "terms"] as const) {
    const document = legalDocuments[slug];
    const html = read(`apps/web/build/client/${slug}/index.html`);
    expect(
      html.includes(`>${document.title}</h1>`),
      `${slug} prerender must contain its primary heading`,
    );
    expect(
      html.includes(`<link rel="canonical" href="https://berryon.ai/${slug}"`),
      `${slug} prerender must contain its apex canonical`,
    );
    expect(
      !html.includes('name="robots" content="noindex,nofollow"'),
      `${slug} prerender must not inherit the SPA noindex meta`,
    );
    expect(
      html.match(/<title>/g)?.length === 1 && html.match(/name="description"/g)?.length === 1,
      `${slug} prerender must contain one title and one description`,
    );
  }
  const changelogHtml = read("apps/web/build/client/changelog/index.html");
  expect(
    changelogHtml.includes(`>${pageCopy.en.changelog.title.replaceAll("'", "&#x27;")}</h1>`),
    "changelog prerender must contain its primary heading",
  );
  expect(
    changelogHtml.includes('<link rel="canonical" href="https://berryon.ai/changelog"'),
    "changelog prerender must contain its apex canonical",
  );
  expect(
    changelogHtml.includes('type="application/ld+json"'),
    "changelog prerender must contain CollectionPage schema",
  );
  expect(
    changelogHtml.includes("data-release-version=") &&
      changelogHtml.includes('data-testid="rich-changelog-story"'),
    "changelog prerender must contain releases and the rich story",
  );
  for (const slug of ["nano-banana-2", "seedance-2-0"] as const) {
    const page = modelPages.find((candidate) => candidate.slug === slug);
    expect(Boolean(page), `${slug} model data is missing`);
    if (!page) continue;
    const html = read(`apps/web/build/client/${slug}/index.html`);
    const heading = html.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/)?.[0];
    expect(heading?.includes(page.title), `${slug} prerender must contain its primary heading`);
    expect(
      html.includes(`<link rel="canonical" href="https://berryon.ai/${slug}"`),
      `${slug} prerender must contain its apex canonical`,
    );
    expect(
      !html.includes('name="robots" content="noindex,nofollow"'),
      `${slug} prerender must not inherit the SPA noindex meta`,
    );
    expect(
      html.match(/<title>/g)?.length === 1 && html.match(/name="description"/g)?.length === 1,
      `${slug} prerender must contain one title and one description`,
    );
    expect(
      html.includes('type="application/ld+json"'),
      `${slug} prerender must contain SoftwareApplication schema`,
    );
  }
  expectText("apps/web/build/client/nano-banana-2/index.html", 'data-testid="model-generator"');
  expectText("apps/web/build/client/seedance-2-0/index.html", 'data-testid="seedance-video-proof"');
  const gptImage2 = modelPages.find((candidate) => candidate.slug === "gpt-image-2");
  expect(Boolean(gptImage2), "gpt-image-2 model data is missing");
  if (gptImage2) {
    const html = read("apps/web/build/client/gpt-image-2/index.html");
    expect(
      html.includes("GPT Image 2") && html.includes(gptImage2.title),
      "gpt-image-2 prerender must contain its primary heading",
    );
    expect(
      html.includes('<link rel="canonical" href="https://berryon.ai/gpt-image-2"'),
      "gpt-image-2 prerender must contain its apex canonical",
    );
    expect(
      !html.includes('name="robots" content="noindex,nofollow"'),
      "gpt-image-2 prerender must not inherit the SPA noindex meta",
    );
    expect(
      html.match(/<title>/g)?.length === 1 && html.match(/name="description"/g)?.length === 1,
      "gpt-image-2 prerender must contain one title and one description",
    );
    expect(
      html.includes('type="application/ld+json"') &&
        html.includes('data-testid="gpt-image-2-evidence"') &&
        html.includes('data-testid="model-generator"'),
      "gpt-image-2 prerender must contain schema, recorded evidence, and the generator",
    );
  }
  const comparisonHtml = read("apps/web/build/client/gpt-image-2-vs-nano-banana-2/index.html");
  expect(
    comparisonHtml.includes(`>${enGptImage2VsNanoBanana2Copy.h1}</h1>`),
    "model comparison prerender must contain its primary heading",
  );
  expect(
    comparisonHtml.includes(
      '<link rel="canonical" href="https://berryon.ai/gpt-image-2-vs-nano-banana-2"',
    ),
    "model comparison prerender must contain its apex canonical",
  );
  expect(
    !comparisonHtml.includes('name="robots" content="noindex,nofollow"'),
    "model comparison prerender must not inherit the SPA noindex meta",
  );
  expect(
    comparisonHtml.match(/<title>/g)?.length === 1 &&
      comparisonHtml.match(/name="description"/g)?.length === 1 &&
      comparisonHtml.includes('data-testid="model-comparison-table"') &&
      comparisonHtml.includes('data-testid="comparison-faq"') &&
      comparisonHtml.includes('"@type":"FAQPage"'),
    "model comparison prerender must contain metadata, task table, FAQ, and schema",
  );
  for (const page of [
    { copy: enImageLayerSeparatorCopy, slug: "image-layer-separator" },
    { copy: enSeedreamLayerizeCopy, slug: "seedream-5-pro-layerize" },
    { copy: { h1Lead: briaAdDelayerCopy.en.title }, slug: "bria-ad-delayer" },
  ]) {
    const html = read(`apps/web/build/client/${page.slug}/index.html`);
    expect(
      html.includes(`>${page.copy.h1Lead}`),
      `${page.slug} prerender must contain its primary heading`,
    );
    expect(
      html.includes(`<link rel="canonical" href="https://berryon.ai/${page.slug}"`),
      `${page.slug} prerender must contain its apex canonical`,
    );
    expect(
      !html.includes('name="robots" content="noindex,nofollow"') &&
        html.match(/<title>/g)?.length === 1 &&
        html.match(/name="description"/g)?.length === 1 &&
        (page.slug === "image-layer-separator"
          ? html.includes('data-testid="layerize-interactive-tool"')
          : html.includes(
              `href="/image-layer-separator?model=${page.slug.replace("-layerize", "")}#try-layerize"`,
            )) &&
        (page.slug === "bria-ad-delayer"
          ? html.match(/data-testid="layerize-preview"/g)?.length === 3
          : html.includes('data-testid="layerize-examples"') &&
            html.includes('data-testid="faq-block"')) &&
        html.includes('"@type":"SoftwareApplication"') &&
        html.includes('"@type":"FAQPage"'),
      `${page.slug} prerender must contain metadata, the tool or its entry, evidence, FAQ, and schema`,
    );
  }
  const canvasGuideEn = read("apps/web/build/client/guides/canvas/index.html");
  expect(
    canvasGuideEn.includes(englishCanvasGuide.hero.title) &&
      canvasGuideEn.includes('<link rel="canonical" href="https://berryon.ai/guides/canvas"') &&
      canvasGuideEn.includes('data-testid="canvas-guide"') &&
      canvasGuideEn.match(/data-guide-section=/g)?.length ===
        REQUIRED_CANVAS_GUIDE_SECTION_IDS.length &&
      canvasGuideEn.includes('"@type":"Article"') &&
      !canvasGuideEn.includes('name="robots" content="noindex,nofollow"'),
    "English canvas guide prerender must contain all guide sections, canonical, and Article schema",
  );
  const canvasGuideZh = read("apps/web/build/client/zh-CN/guides/canvas/index.html");
  expect(
    canvasGuideZh.includes(canvasGuide.hero.title.split("，")[0]) &&
      canvasGuideZh.includes(canvasGuide.hero.title.split("，")[1] ?? "") &&
      canvasGuideZh.includes(
        '<link rel="canonical" href="https://berryon.ai/zh-CN/guides/canvas"',
      ) &&
      canvasGuideZh.includes('data-testid="canvas-guide"') &&
      canvasGuideZh.match(/data-guide-section=/g)?.length ===
        REQUIRED_CANVAS_GUIDE_SECTION_IDS.length &&
      canvasGuideZh.includes('"@type":"Article"') &&
      !canvasGuideZh.includes('name="robots" content="noindex,nofollow"'),
    "Chinese canvas guide prerender must contain all guide sections, canonical, and Article schema",
  );
  const promptLibrary = read("apps/web/build/client/prompts/index.html");
  expect(
    promptLibrary.includes(`>${pageCopy.en.prompts.index.title}</h1>`) &&
      promptLibrary.includes('<link rel="canonical" href="https://berryon.ai/prompts"') &&
      promptLibrary.match(/data-testid="prompt-category-section"/g)?.length ===
        getPromptSourceCategoryGroups().length &&
      promptLibrary.match(/data-prompt-card=/g)?.length === prompts.length &&
      !promptLibrary.includes('name="robots" content="noindex,nofollow"'),
    "prompt library prerender must contain every prompt category and prompt card",
  );
  const pricing = read("apps/web/build/client/pricing/index.html");
  expect(
    pricing.includes(`>${publicMessages.pricingPage.hero.title}</h1>`) &&
      pricing.includes('<link rel="canonical" href="https://berryon.ai/pricing"') &&
      pricing.includes(publicMessages.pricingPage.hero.subscriptionCta) &&
      pricing.includes(publicMessages.pricingPage.hero.creditsCta) &&
      Object.values(publicMessages.pricingPage.creditPackNames).every((name) =>
        pricing.includes(name),
      ) &&
      pricing.match(/"@type":"Offer"/g)?.length ===
        BERRYON_SUBSCRIPTION_PLANS.length + CREDIT_PACKAGES.length &&
      pricing.includes('"@type":"Service"') &&
      !pricing.includes('name="robots" content="noindex,nofollow"'),
    "pricing prerender must contain subscription and credit purchase modes, offers, and Service schema",
  );
  const localizedPrerenders = [
    {
      canonical: "https://berryon.ai/zh-CN",
      heading: pageCopy["zh-CN"].home.hero.proofTitle,
      lang: "zh-CN",
      path: "zh-CN/index.html",
      title: pageCopy["zh-CN"].home.seo.title,
    },
    {
      canonical: "https://berryon.ai/ja/nano-banana-2",
      heading: getModelPageBySlug("nano-banana-2", "ja")?.title,
      lang: "ja",
      path: "ja/nano-banana-2/index.html",
      title: getModelPageBySlug("nano-banana-2", "ja")?.seo.title,
    },
    {
      canonical: "https://berryon.ai/ko/privacy",
      heading: getLegalDocument("privacy", "ko").title,
      lang: "ko",
      path: "ko/privacy/index.html",
      title: `${getLegalDocument("privacy", "ko").title} | Berryon`,
    },
    {
      canonical: "https://berryon.ai/ja/ai-logo-generator",
      heading: getToolPageBySlug("ai-logo-generator", "ja")?.title,
      lang: "ja",
      path: "ja/ai-logo-generator/index.html",
      title: getToolPageBySlug("ai-logo-generator", "ja")?.seo.title,
    },
  ];
  for (const page of localizedPrerenders) {
    expect(page.heading && page.title, `${page.path} source copy is missing`);
    const html = read(`apps/web/build/client/${page.path}`);
    const heading = html.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/)?.[0];
    expect(
      html.includes(`<html lang="${page.lang}"`) &&
        html.includes(`<title>${page.title}</title>`) &&
        heading?.includes(page.heading ?? "") &&
        html.includes(`<link rel="canonical" href="${page.canonical}"`) &&
        ["en", "zh-CN", "ja", "ko", "x-default"].every((locale) =>
          html.includes(`rel="alternate" hrefLang="${locale}"`),
        ) &&
        !html.includes('name="robots" content="noindex,nofollow"') &&
        !/(?:common|public):[a-zA-Z]/.test(html),
      `${page.path} must contain localized HTML, metadata, alternate links, and resolved copy`,
    );
  }
  const publicRedirects = [
    ["/landing", "https://berryon.ai/"],
    ["/welcome", "https://berryon.ai/"],
    ["/home", "/app"],
    ["/canvas", "/projects"],
    ["/settings", "/app"],
    ["/brand-setup", "/projects"],
    ["/explore", "/app"],
    ["/u", "/app"],
  ];
  for (const [source, destination] of publicRedirects) {
    expectRedirect("apps/web/build/client/_redirects", source, destination);
  }
  for (const page of browserImageToolPages) {
    for (const alias of page.aliases ?? []) {
      expectRedirect("apps/web/build/client/_redirects", alias, page.route);
    }
  }
}
checkWebArtifacts();
checkPublicGeneratorContracts(root);
console.log("[ok] domain cutover build artifacts are ready");
