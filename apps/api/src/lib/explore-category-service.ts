import { and, asc, eq } from "drizzle-orm";
import { db } from "../db";
import { exploreCategories } from "../db/schema";

type ErrorCode = "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND";
type MakeExploreError = (message: string, status: number, code: ErrorCode) => Error;

export async function listActiveExploreCategories() {
  return db
    .select({
      slug: exploreCategories.slug,
      labelZh: exploreCategories.labelZh,
      labelEn: exploreCategories.labelEn,
      descriptionZh: exploreCategories.descriptionZh,
      descriptionEn: exploreCategories.descriptionEn,
      sortOrder: exploreCategories.sortOrder,
      isActive: exploreCategories.isActive,
    })
    .from(exploreCategories)
    .where(eq(exploreCategories.isActive, true))
    .orderBy(asc(exploreCategories.sortOrder), asc(exploreCategories.slug));
}

export async function assertActiveExploreCategory(
  slug: string | null | undefined,
  makeError: MakeExploreError,
) {
  if (slug == null) {
    return null;
  }

  const normalizedSlug = slug.trim();
  const [category] = await db
    .select({ slug: exploreCategories.slug })
    .from(exploreCategories)
    .where(and(eq(exploreCategories.slug, normalizedSlug), eq(exploreCategories.isActive, true)))
    .limit(1);

  if (!category) {
    throw makeError("Public category is not available", 400, "BAD_REQUEST");
  }

  return normalizedSlug;
}
