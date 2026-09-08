import assert from "node:assert/strict";
import test from "node:test";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  getLocalizedToolPages,
  getToolPageStandardSections,
  toolPages,
} from "../../../marketing/data";
import { componentCopy } from "../../../marketing/data/locales/components";
import {
  toolPageFaqCopy,
  toolPageSectionsCopy,
} from "../../../marketing/data/locales/tool-page-sections";
import {
  getToolPageExampleSection,
  getToolPageGallerySection,
} from "../../../marketing/data/tool-page-examples";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { ToolExampleSections } from "./tool-example-sections";
import { RelatedTools, ToolPageFaq } from "./tool-page-footer";
import { ToolStandardSections } from "./tool-standard-sections";

function assertRendered(html: string, value: string, message: string) {
  value = marketingAssetUrl(value);
  const escaped = value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
  assert.ok(html.includes(value) || html.includes(escaped), message);
}

function assertNotRendered(html: string, value: string, message: string) {
  value = marketingAssetUrl(value);
  const escaped = value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
  assert.equal(html.includes(value) || html.includes(escaped), false, message);
}

test("SSR preserves every localized tool-page section asset, caption, item, FAQ, and related link", () => {
  for (const locale of MARKETING_LOCALES) {
    const localizedPages = getLocalizedToolPages(locale);

    for (const sourcePage of toolPages) {
      const page = localizedPages.find((candidate) => candidate.slug === sourcePage.slug);
      assert.ok(page, `missing ${locale} page ${sourcePage.slug}`);

      const html = renderToStaticMarkup(
        createElement(
          Fragment,
          null,
          createElement(ToolExampleSections, { locale, page }),
          createElement(ToolStandardSections, { locale, page }),
          createElement(ToolPageFaq, { locale, page }),
          createElement(RelatedTools, { locale, page }),
        ),
      );

      const exampleSection = getToolPageExampleSection(page.slug, locale);
      if (exampleSection) {
        for (const value of [
          exampleSection.eyebrow,
          exampleSection.title,
          exampleSection.body,
          exampleSection.beforeLabel,
          exampleSection.afterLabel,
        ]) {
          assertRendered(html, value, `${locale}/${page.slug} missing example copy: ${value}`);
        }
        for (const example of exampleSection.examples) {
          for (const value of [
            example.beforeSrc,
            example.beforeAlt,
            example.afterSrc,
            example.afterAlt,
            example.title,
            example.note,
          ]) {
            assertRendered(html, value, `${locale}/${page.slug} missing example value: ${value}`);
          }
        }
      }

      const gallerySection = getToolPageGallerySection(page.slug, locale);
      if (gallerySection) {
        for (const value of [gallerySection.title, gallerySection.body]) {
          assertRendered(html, value, `${locale}/${page.slug} missing gallery copy: ${value}`);
        }
        for (const example of gallerySection.examples) {
          for (const value of [
            example.src,
            example.alt,
            example.title,
            example.structure,
            example.note,
          ]) {
            assertRendered(html, value, `${locale}/${page.slug} missing gallery value: ${value}`);
          }
        }
      }

      const standardSections = getToolPageStandardSections(page.slug, locale);
      const standardCopy = toolPageSectionsCopy[locale];
      for (const [section, values] of [
        ["useCases", [standardCopy.useCases, standardCopy.useCasesTitle]],
        ["steps", [standardCopy.steps, standardCopy.stepsTitle]],
        ["limits", [standardCopy.limits, standardCopy.limitsTitle]],
      ] as const) {
        for (const value of values) {
          const check = standardSections[section].length ? assertRendered : assertNotRendered;
          check(html, value, `${locale}/${page.slug} incorrect ${section} copy: ${value}`);
        }
      }
      for (const item of [
        ...standardSections.useCases,
        ...standardSections.steps,
        ...standardSections.limits,
      ]) {
        assertRendered(
          html,
          item.title,
          `${locale}/${page.slug} missing standard title: ${item.title}`,
        );
        assertRendered(
          html,
          item.body,
          `${locale}/${page.slug} missing standard body: ${item.body}`,
        );
      }

      const faqDefaults = componentCopy[locale].faq;
      const faqCopy = toolPageFaqCopy[locale];
      const faqTitle = faqCopy.title(page.title);
      const faqBody = faqCopy.body(page.primaryKeyword);
      for (const value of [faqDefaults.eyebrow, faqTitle, faqBody]) {
        assertRendered(html, value, `${locale}/${page.slug} missing FAQ copy: ${value}`);
      }
      for (const value of [faqDefaults.title, faqDefaults.body, ...faqDefaults.chips]) {
        assertNotRendered(html, value, `${locale}/${page.slug} rendered FAQ default: ${value}`);
      }
      for (const faq of page.faqs) {
        assertRendered(html, faq.question, `${locale}/${page.slug} missing FAQ question`);
        assertRendered(html, faq.answer, `${locale}/${page.slug} missing FAQ answer`);
      }

      const relatedCopy = componentCopy[locale].relatedTools;
      for (const value of [
        relatedCopy.eyebrow,
        relatedCopy.defaultTitle,
        relatedCopy.body,
        relatedCopy.openRoute,
      ]) {
        assertRendered(html, value, `${locale}/${page.slug} missing related copy: ${value}`);
      }
      for (const slug of page.relatedTools) {
        const relatedPage = localizedPages.find((candidate) => candidate.slug === slug);
        assert.ok(relatedPage, `${locale}/${page.slug} missing related page ${slug}`);
        assertRendered(
          html,
          `href="${getLocalizedPath(relatedPage.route, locale)}"`,
          `${locale}/${page.slug} missing related link ${slug}`,
        );
        assertRendered(
          html,
          relatedPage.title,
          `${locale}/${page.slug} missing related title ${slug}`,
        );
        assertRendered(
          html,
          relatedPage.description,
          `${locale}/${page.slug} missing related description ${slug}`,
        );
      }
    }
  }
});
