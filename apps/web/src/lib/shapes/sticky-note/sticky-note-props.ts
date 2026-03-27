import { type RecordProps, T } from "tldraw";
import type { TLStickyNoteShape } from "./sticky-note-types";

export const stickyNoteProps: RecordProps<TLStickyNoteShape> = {
  w: T.number,
  h: T.number,
  color: T.string,
  content: T.string,
};
