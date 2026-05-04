import type { GenerationTaskSummary, PublishExploreAssetSelection } from "@repo/shared";

const MAX_SELECTED_ASSETS = 24;
const MAX_TAGS = 8;

export type PublishableGenerationTask = GenerationTaskSummary & {
  results: NonNullable<GenerationTaskSummary["results"]>;
};

export function getPublishableTasks(tasks: GenerationTaskSummary[]): PublishableGenerationTask[] {
  return tasks.filter(
    (task): task is PublishableGenerationTask =>
      task.status === "succeeded" && Array.isArray(task.results) && task.results.length > 0,
  );
}

export function getDefaultCoverMediaId(
  selectedAssets: PublishExploreAssetSelection[],
): string | undefined {
  return selectedAssets[0]?.mediaId;
}

export function isPublishAssetSelected(
  selectedAssets: PublishExploreAssetSelection[],
  mediaId: string,
): boolean {
  return selectedAssets.some((asset) => asset.mediaId === mediaId);
}

export function togglePublishAsset(
  tasks: GenerationTaskSummary[],
  selectedAssets: PublishExploreAssetSelection[],
  taskId: string,
  mediaId: string,
): PublishExploreAssetSelection[] {
  if (isPublishAssetSelected(selectedAssets, mediaId)) {
    return selectedAssets.filter((asset) => asset.mediaId !== mediaId);
  }

  if (selectedAssets.length >= MAX_SELECTED_ASSETS) {
    return selectedAssets;
  }

  const task = getPublishableTasks(tasks).find((candidate) => candidate.id === taskId);
  const hasResult = task?.results.some((result) => result.mediaId === mediaId) ?? false;

  if (!hasResult) {
    return selectedAssets;
  }

  return [...selectedAssets, { taskId, mediaId }];
}

export function parsePublishTags(input: string): string[] {
  const tags = input
    .split(/[,\s]+/)
    .map((tag) => tag.trim())
    .map((tag) => tag.slice(0, 40))
    .filter(Boolean);

  return [...new Set(tags)].slice(0, MAX_TAGS);
}
