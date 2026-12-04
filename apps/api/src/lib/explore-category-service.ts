import { and, asc, eq } from "drizzle-orm";
import { db } from "../db";
import { exploreCategories } from "../db/schema";

type ErrorCode = "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND";
type MakeExploreError = (message: string, status: number, code: ErrorCode) => Error;

const CATEGORY_CACHE_TTL_MS = 60_000;
let activeCategoriesCache: {
  data: Array<{
    slug: string;
    labelZh: string;
    labelEn: string;
    descriptionZh: string | null;
    descriptionEn: string | null;
    sortOrder: number;
    isActive: boolean;
  }>;
  expiresAt: number;
} | null = null;

export async function listActiveExploreCategories() {
  const useCache = process.env.NODE_ENV !== "test";
  if (useCache && activeCategoriesCache && Date.now() < activeCategoriesCache.expiresAt) {
    return activeCategoriesCache.data;
  }

  const rows = await db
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

  if (useCache) {
    activeCategoriesCache = { data: rows, expiresAt: Date.now() + CATEGORY_CACHE_TTL_MS };
  }
  return rows;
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
