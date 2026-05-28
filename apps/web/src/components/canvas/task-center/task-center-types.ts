import type { GenerationTaskSummary, PublishExploreAssetSelection } from "@repo/shared";

export type TaskCenterPurpose = "browse" | "publish";
export type PublishStep = "select" | "settings";

export type TaskResult = NonNullable<GenerationTaskSummary["results"]>[number];

export interface TaskSelectionState {
  taskId: string | null;
  mediaId: string | null;
}

export interface TaskPreviewState {
  taskId: string;
  mediaId: string | null;
}

export interface TaskSelectionConfig {
  enabled: boolean;
  selectedAssets: PublishExploreAssetSelection[];
  onToggleAsset: (taskId: string, mediaId: string) => void;
}
