import { type RecordProps, T } from "tldraw";
import { STICKY_NOTE_COLORS, type StickyNoteColor } from "./sticky-note-colors";
import type { TLStickyNoteShape } from "./sticky-note-types";

const stickyNoteColorValidator = T.setEnum(
  new Set(Object.keys(STICKY_NOTE_COLORS) as StickyNoteColor[]),
);

export const stickyNoteProps: RecordProps<TLStickyNoteShape> = {
  w: T.number,
  h: T.number,
  color: stickyNoteColorValidator,
  content: T.string,
};
