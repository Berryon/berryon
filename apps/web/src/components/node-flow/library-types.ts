import type { NodeFlowMedia } from "@repo/shared";

export interface NodeFlowLibraryAsset {
  id: string;
  title: string;
  type: "image" | "video";
  r2Url: string;
  thumbnailR2Url?: string | null;
  folderId: string | null;
  isFavorite: boolean;
  width?: number | null;
  height?: number | null;
  duration?: number | null;
  createdAt?: string;
}

export type InsertNodeFlowLibraryMedia = (
  type: "image" | "video",
  media: NodeFlowMedia,
  title: string,
  point?: { x: number; y: number },
) => boolean;
