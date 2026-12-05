export const MAX_EXPLORE_SELECTED_MEDIA = 24;

export interface ExploreMediaSelectionItem {
  mediaId: string;
  title?: string;
}

export interface ExploreCurrentAssetSelection {
  mediaId: string;
  title: string | null;
  sortOrder: number;
}

export function createExploreMediaSelection(
  assets: ExploreCurrentAssetSelection[],
): ExploreMediaSelectionItem[] {
  return [...assets]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((asset) => ({
      mediaId: asset.mediaId,
      title: asset.title ?? undefined,
    }));
}

export function isExploreMediaSelected(
  selected: ExploreMediaSelectionItem[],
  mediaId: string,
): boolean {
  return selected.some((item) => item.mediaId === mediaId);
}

export function toggleExploreMediaSelection(
  selected: ExploreMediaSelectionItem[],
  media: ExploreMediaSelectionItem,
  maxSelected = MAX_EXPLORE_SELECTED_MEDIA,
): ExploreMediaSelectionItem[] {
  if (isExploreMediaSelected(selected, media.mediaId)) {
    return selected.filter((item) => item.mediaId !== media.mediaId);
  }

  if (selected.length >= maxSelected) {
    return selected;
  }

  return [...selected, media];
}

export function moveExploreSelectedMedia(
  selected: ExploreMediaSelectionItem[],
  mediaId: string,
  offset: -1 | 1,
): ExploreMediaSelectionItem[] {
  const currentIndex = selected.findIndex((item) => item.mediaId === mediaId);
  const nextIndex = currentIndex + offset;
  if (currentIndex < 0 || nextIndex < 0 || nextIndex >= selected.length) {
    return selected;
  }

  const nextSelected = [...selected];
  const [item] = nextSelected.splice(currentIndex, 1);
  nextSelected.splice(nextIndex, 0, item);
  return nextSelected;
}

export function getExploreCoverMediaId(
  selected: ExploreMediaSelectionItem[],
  requestedCoverMediaId?: string,
): string | undefined {
  if (requestedCoverMediaId && isExploreMediaSelected(selected, requestedCoverMediaId)) {
    return requestedCoverMediaId;
  }

  return selected[0]?.mediaId;
}

export function parseExploreTags(input: string): string[] {
  const tags = input
    .split(/[,\s]+/)
    .map((tag) => tag.trim())
    .map((tag) => tag.slice(0, 40))
    .filter(Boolean);

  return [...new Set(tags)].slice(0, 8);
}
