import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./index.tsx"), "utf8");

test("explore page loads public categories", () => {
  assert.match(source, /useExploreCategories/);
  assert.match(source, /categoriesData\?\.categories/);
});

test("explore page resolves public category labels through i18n", () => {
  assert.match(source, /explore\.categories\.\$\{categorySlug\}\.label/);
  assert.doesNotMatch(source, /labelZh|labelEn/);
  assert.doesNotMatch(source, /i18n\.resolvedLanguage/);
});

test("explore page passes public category filters into the infinite list query", () => {
  assert.match(source, /selectedCategorySlug/);
  assert.match(source, /publicCategorySlug/);
  assert.match(source, /useInfiniteExploreWorks\(listParams\)/);
});

test("explore page passes a stable load-more handler into the masonry grid", () => {
  assert.match(source, /useCallback/);
  assert.match(source, /const handleLoadMore = useCallback/);
  assert.match(source, /onLoadMore=\{handleLoadMore\}/);
});
