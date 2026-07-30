import type { TFunction } from "i18next";

export interface MentionItem {
  id: string;
  name: string;
  type: "image";
  thumbnailUrl: string;
}

/**
 * Source shape for deriving mention items. Kept structural so this module
 * stays decoupled from `RefImage` in the composer.
 */
export interface RefImageLike {
  id: string;
  src: string;
  name?: string;
}

/**
 * Derive mention candidates from the current reference-image row. Ordering
 * is preserved from the caller (locked refs first, then manual refs), and
 * each item is numbered 1..N for display.
 */
export function deriveMentionItemsFromRefs(
  refImages: RefImageLike[],
  t: TFunction<"canvas">,
): MentionItem[] {
  return refImages.map((ref, index) => ({
    id: ref.id,
    name: ref.name?.trim() || t("unifiedBar.mentionImageLabel", { n: index + 1 }),
    type: "image",
    thumbnailUrl: ref.src,
  }));
}

/**
 * Filter mention items by a query string (case-insensitive substring match).
 */
export function filterMentionItems(items: MentionItem[], query: string): MentionItem[] {
  if (!query) return items;
  const lowerQuery = query.toLowerCase();
  return items.filter((item) => item.name.toLowerCase().includes(lowerQuery));
}
