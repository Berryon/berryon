import { type RecordProps, T } from "tldraw";
import type { TLStoryboardTableShape } from "./storyboard-table-types";

export const storyboardTableProps: RecordProps<TLStoryboardTableShape> = {
  w: T.number,
  h: T.number,
  title: T.string,
  rows: T.arrayOf(T.any),
  characters: T.arrayOf(T.any),
  refImageIds: T.arrayOf(T.string),
};
