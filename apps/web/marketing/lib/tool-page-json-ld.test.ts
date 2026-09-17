import assert from "node:assert/strict";
import test from "node:test";
import { getLocalizedToolPages, getPromptsBySlugs } from "../data";
import { MARKETING_LOCALES } from "./i18n";
import { createToolPageJsonLd } from "./tool-page-json-ld";

const GOOGLE_SOFTWARE_APP_TYPES = new Set([
  "SoftwareApplication",
  "WebApplication",
  "MobileApplication",
  "VideoGame",
]);

const FORBIDDEN_SOFTWARE_APP_KEYS = ["aggregateRating", "offers", "review"] as const;

function walkJson(value: unknown, visit: (record: Record<string, unknown>) => void) {
  if (Array.isArray(value)) {
    for (const item of value) walkJson(item, visit);
    return;
  }
  if (!value || typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  visit(record);
  for (const nested of Object.values(record)) walkJson(nested, visit);
}

test("tool page JSON-LD omits SoftwareApplication fields Google/Semrush require", () => {
  for (const locale of MARKETING_LOCALES) {
    for (const page of getLocalizedToolPages(locale)) {
      const prompts = getPromptsBySlugs(page.promptPresetIds);
      const jsonLd = createToolPageJsonLd({
        locale,
        page,
        prompts,
        usesInlineToolRunner: true,
      });
      const context = `${locale} ${page.slug}`;
      const types = jsonLd.map((item) => item["@type"]);

      assert.equal(types[0], "FAQPage", context);
      assert.equal(types[1], "BreadcrumbList", context);
      assert.equal(types[2], "WebPage", context);
      assert.equal(types[3], "HowTo", context);
      if (prompts.length > 0) assert.equal(types[4], "ItemList", context);

      walkJson(jsonLd, (record) => {
        const type = record["@type"];
        assert.equal(
          typeof type === "string" && GOOGLE_SOFTWARE_APP_TYPES.has(type),
          false,
          `${context}: unexpected ${String(type)}`,
        );
        for (const key of FORBIDDEN_SOFTWARE_APP_KEYS) {
          assert.equal(record[key], undefined, `${context}: unexpected ${key}`);
        }
      });
    }
  }
});

test("operation and prompt modes keep FAQ, breadcrumb, and HowTo without invented offers", () => {
  const page = getLocalizedToolPages("en").find((item) => item.slug === "ai-background-remover");
  assert.ok(page);
  const promptPage = getLocalizedToolPages("zh-CN").find(
    (item) => item.slug === "ai-character-sheet-generator",
  );
  assert.ok(promptPage);

  const operation = createToolPageJsonLd({
    locale: "en",
    page,
    prompts: [],
    structuredDataMode: "operation",
    usesInlineToolRunner: true,
  });
  const prompt = createToolPageJsonLd({
    locale: "zh-CN",
    page: promptPage,
    prompts: getPromptsBySlugs(promptPage.promptPresetIds),
    structuredDataMode: "prompt",
    usesInlineToolRunner: true,
  });

  assert.deepEqual(
    operation.map((item) => item["@type"]),
    ["FAQPage", "BreadcrumbList", "WebPage", "HowTo"],
  );
  assert.equal(operation[2]?.name, page.title);
  assert.equal(operation[2]?.url, "https://berryon.art/ai-background-remover");
  const howTo = operation[3];
  assert.ok(howTo);
  if (!Array.isArray(howTo.step)) {
    throw new Error("operation HowTo is missing steps");
  }
  assert.equal(howTo.step.length, 3);

  assert.equal(prompt[0]?.["@type"], "FAQPage");
  assert.equal(prompt[1]?.["@type"], "BreadcrumbList");
  assert.equal(prompt[2]?.["@type"], "WebPage");
  assert.equal(prompt[3]?.["@type"], "HowTo");
  assert.equal(prompt[2]?.url, "https://berryon.art/zh-CN/ai-character-sheet-generator");
});
