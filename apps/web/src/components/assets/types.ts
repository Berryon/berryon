export interface AssetLibraryItem {
  id: string;
  type: string;
  title: string;
  r2Url?: string | null;
  thumbnailR2Url?: string | null;
  content?: string | null;
  width?: number | null;
  height?: number | null;
  fileSize?: number | null;
  createdAt?: string | null;
}

export type AddAssetToCanvasHandler = (asset: AssetLibraryItem) => Promise<void>;
export type InsertAssetsToCanvasHandler = (assets: AssetLibraryItem[]) => Promise<void>;
export type UsePromptAssetHandler = (prompt: string) => void;
