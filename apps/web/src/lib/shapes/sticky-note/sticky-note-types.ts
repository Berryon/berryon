import type { TLBaseShape } from "tldraw";
import type { StickyNoteColor } from "./sticky-note-colors";

export const STICKY_NOTE_SHAPE_TYPE = "sticky-note" as const;

export const STICKY_NOTE_FONT_SIZES = [12, 14, 16, 20, 24, 32, 40, 56] as const;
export type StickyNoteFontSize = (typeof STICKY_NOTE_FONT_SIZES)[number];
export const DEFAULT_STICKY_NOTE_FONT_SIZE: StickyNoteFontSize = 14;

export type TLStickyNoteShape = TLBaseShape<
  typeof STICKY_NOTE_SHAPE_TYPE,
  {
    w: number;
    h: number;
    color: StickyNoteColor;
    content: string;
    fontSize: StickyNoteFontSize;
  }
>;
