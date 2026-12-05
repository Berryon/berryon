import type { ListExploreWorks } from "@repo/shared";

export const SHOWCASE_CATEGORY = "showcase";

export function isShowcaseCategory(category: string | null | undefined): boolean {
  return category?.trim().toLowerCase() === SHOWCASE_CATEGORY;
}

export function getVisibleExploreCategory(category: string | null | undefined): string | null {
  if (!category || isShowcaseCategory(category)) {
    return null;
  }

  const trimmed = category.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getShowcaseExploreListParams(size: number): ListExploreWorks {
  return {
    category: SHOWCASE_CATEGORY,
    cursor: null,
    size,
  };
}
