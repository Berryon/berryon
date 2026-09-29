import assert from "node:assert/strict";
import test from "node:test";
import { MARKETING_LOCALES } from "./i18n";
import { createBreadcrumbJsonLd } from "./page-meta";

type Crumb = { position: number; name: string; item: string };

function crumbs(
  items: Array<{ name: string; path: string }>,
  locale: (typeof MARKETING_LOCALES)[number],
) {
  const list = createBreadcrumbJsonLd(items, locale).itemListElement as Crumb[];
  return list.map(({ position, name, item }) => ({ position, name, item }));
}

test("singleton page gets a localized homepage before the current page", () => {
  for (const locale of MARKETING_LOCALES) {
    const prefix = locale === "en" ? "" : `/${locale}`;
    assert.deepEqual(crumbs([{ name: "Example", path: "/example" }], locale), [
      { position: 1, name: "Berryon", item: `https://berryon.art${prefix || "/"}` },
      { position: 2, name: "Example", item: `https://berryon.art${prefix}/example` },
    ]);
  }
});

test("an existing localized or unlocalized homepage is not duplicated", () => {
  for (const path of ["/", "/zh-CN/"]) {
    assert.deepEqual(
      crumbs(
        [
          { name: "Home", path },
          { name: "Example", path: "/example" },
        ],
        "zh-CN",
      ),
      [
        { position: 1, name: "Home", item: "https://berryon.art/zh-CN" },
        { position: 2, name: "Example", item: "https://berryon.art/zh-CN/example" },
      ],
    );
  }
});

test("existing hierarchy keeps its order and inputs remain unchanged", () => {
  const items = [
    { name: "AI tools", path: "/image-tools" },
    { name: "Example", path: "/example" },
  ];
  const before = structuredClone(items);

  assert.deepEqual(crumbs(items, "ja"), [
    { position: 1, name: "Berryon", item: "https://berryon.art/ja" },
    { position: 2, name: "AI tools", item: "https://berryon.art/ja/image-tools" },
    { position: 3, name: "Example", item: "https://berryon.art/ja/example" },
  ]);
  assert.deepEqual(items, before);
});

test("empty and homepage-only trails do not invent a page", () => {
  assert.deepEqual(crumbs([], "en"), []);
  assert.deepEqual(crumbs([{ name: "Home", path: "/" }], "en"), [
    { position: 1, name: "Home", item: "https://berryon.art/" },
  ]);
});
