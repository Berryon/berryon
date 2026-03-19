import type { TLBaseShape } from "tldraw";

export const STORYBOARD_TABLE_TYPE = "storyboard-table" as const;

export interface StoryboardRow {
  id: string;
  name: string;
  timeRange: string;
  shotType: string;
  cameraWork: string;
  soundEffect: string;
  dialogue: string;
  scene: string;
}

export interface TableCharacter {
  shapeId: string;
  name: string;
  thumbnailUrl: string;
  referenceUrls: string[];
}

export type TLStoryboardTableShape = TLBaseShape<
  typeof STORYBOARD_TABLE_TYPE,
  {
    w: number;
    h: number;
    title: string;
    rows: StoryboardRow[];
    characters: TableCharacter[];
    refImageIds: string[];
  }
>;
