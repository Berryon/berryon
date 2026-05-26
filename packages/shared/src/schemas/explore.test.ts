import { describe, expect, it } from "vitest";

import {
  exploreWorkSummarySchema,
  listExploreCategoriesResponseSchema,
  listExploreWorksSchema,
  publishExploreWorkSchema,
  updateExploreWorkSchema,
} from "./explore";

const workSummary = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "aurel-leaf-serum-paid-social-hook-frame",
  title: "Aurel Leaf Serum | Paid Social Hook Frame",
  description: null,
  category: "showcase",
  tags: [],
  coverAssetId: "22222222-2222-4222-8222-222222222222",
  coverUrl: "https://cdn.berryon.art/example.webp",
  coverWidth: 1080,
  coverHeight: 1350,
  mediaCount: 1,
  remixAllowed: true,
  author: {
    id: "user-1",
    name: null,
    image: null,
  },
  createdAt: "2026-05-26T00:00:00.000Z",
  updatedAt: "2026-05-26T00:00:00.000Z",
};

describe("explore category schemas", () => {
  it("accepts ordered bilingual public explorer categories", () => {
    const parsed = listExploreCategoriesResponseSchema.parse({
      categories: [
        {
          slug: "ecommerce-product",
          labelZh: "电商商品图",
          labelEn: "E-commerce Product Images",
          descriptionZh: "主图、详情图、卖点图、套装图",
          descriptionEn: "Main images, detail images, benefit images, and bundles.",
          sortOrder: 10,
          isActive: true,
        },
        {
          slug: "brand-visuals",
          labelZh: "品牌与视觉系统",
          labelEn: "Brand & Visual Systems",
          descriptionZh: null,
          descriptionEn: null,
          sortOrder: 20,
          isActive: false,
        },
      ],
    });

    expect(parsed.categories).toHaveLength(2);
    expect(parsed.categories[0]).toMatchObject({
      slug: "ecommerce-product",
      labelZh: "电商商品图",
      labelEn: "E-commerce Product Images",
      sortOrder: 10,
      isActive: true,
    });
  });

  it("carries public category slugs on explore work summaries", () => {
    expect(
      exploreWorkSummarySchema.parse({
        ...workSummary,
        publicCategorySlug: "paid-ad-creative",
      }).publicCategorySlug,
    ).toBe("paid-ad-creative");

    expect(
      exploreWorkSummarySchema.parse({
        ...workSummary,
        publicCategorySlug: null,
      }).publicCategorySlug,
    ).toBeNull();
  });

  it("accepts category filters and write inputs without changing legacy category", () => {
    expect(
      listExploreWorksSchema.parse({
        size: 30,
        publicCategorySlug: "brand-visuals",
      }),
    ).toMatchObject({
      cursor: null,
      size: 30,
      publicCategorySlug: "brand-visuals",
    });

    expect(
      publishExploreWorkSchema.parse({
        projectId: "33333333-3333-4333-8333-333333333333",
        title: "Weekend Bouquet Bar",
        category: "showcase",
        publicCategorySlug: "small-business",
        selectedAssets: [
          {
            taskId: "44444444-4444-4444-8444-444444444444",
            mediaId: "55555555-5555-4555-8555-555555555555",
          },
        ],
      }).publicCategorySlug,
    ).toBe("small-business");

    expect(
      updateExploreWorkSchema.parse({
        workId: "66666666-6666-4666-8666-666666666666",
        publicCategorySlug: null,
      }).publicCategorySlug,
    ).toBeNull();
  });
});
