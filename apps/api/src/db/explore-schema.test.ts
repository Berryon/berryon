import { getTableColumns } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import * as exploreSchema from "./schema-explore";
import { exploreWorks } from "./schema-explore";

describe("explore public category schema", () => {
  it("defines controlled public categories and a nullable work category link", () => {
    expect("exploreCategories" in exploreSchema).toBe(true);

    const workColumns = getTableColumns(exploreWorks);
    expect(workColumns.publicCategorySlug.name).toBe("public_category_slug");

    const categories = exploreSchema.exploreCategories;
    const categoryColumns = getTableColumns(categories);
    expect(categoryColumns.slug.name).toBe("slug");
    expect(categoryColumns.labelZh.name).toBe("label_zh");
    expect(categoryColumns.labelEn.name).toBe("label_en");
    expect(categoryColumns.sortOrder.name).toBe("sort_order");
    expect(categoryColumns.isActive.name).toBe("is_active");
  });
});
