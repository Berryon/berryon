import assert from "node:assert/strict";
import test from "node:test";

import {
  getMockExploreCategories,
  listMockExploreWorks,
  shouldUseMockExplore,
} from "./mock-explore";

test("mock explore mode is enabled by query param and persists in session storage", () => {
  const storage = new Map<string, string>();
  const adapter = {
    getItem: (key: string) => storage.get(key) ?? null,
    removeItem: (key: string) => storage.delete(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  };

  assert.equal(shouldUseMockExplore("?_mockExplore=1", adapter, true), true);
  assert.equal(shouldUseMockExplore("", adapter, true), true);
  assert.equal(shouldUseMockExplore("?_mockExplore=0", adapter, true), false);
  assert.equal(shouldUseMockExplore("?_mockExplore=1", adapter, false), false);
});

test("mock explore works return multiple cursor-based pages", () => {
  const firstPage = listMockExploreWorks({ size: 30 });
  assert.equal(firstPage.works.length, 30);
  assert.ok(firstPage.nextCursor);

  const secondPage = listMockExploreWorks({ size: 30, cursor: firstPage.nextCursor });
  assert.equal(secondPage.works.length, 30);
  assert.notEqual(secondPage.works[0]?.id, firstPage.works[0]?.id);
  assert.ok(secondPage.nextCursor);
});

test("mock explore works can be filtered by public category", () => {
  const category = getMockExploreCategories().categories[0];
  assert.ok(category);

  const page = listMockExploreWorks({
    size: 10,
    publicCategorySlug: category.slug,
  });

  assert.equal(page.works.length, 10);
  assert.ok(page.nextCursor);
  assert.deepEqual(
    new Set(page.works.map((work) => work.publicCategorySlug)),
    new Set([category.slug]),
  );
});
