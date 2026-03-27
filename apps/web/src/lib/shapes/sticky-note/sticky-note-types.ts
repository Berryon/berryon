import type { TLBaseShape } from "tldraw";
import type { StickyNoteColor } from "./sticky-note-colors";

export const STICKY_NOTE_SHAPE_TYPE = "sticky-note" as const;

export type TLStickyNoteShape = TLBaseShape<
  typeof STICKY_NOTE_SHAPE_TYPE,
  {
    w: number;
    h: number;
    color: StickyNoteColor;
    content: string;
  }
>;
