import { getBrandFont } from "@repo/shared";
import { BerryonFrameShapeUtil } from "@/lib/frame-shape-util";
import { BerryonImageShapeUtil } from "@/lib/image-shape-util";
import { MockupShapeUtil } from "@/lib/shapes/mockup/mockup-util";
import { ScriptShapeUtil } from "@/lib/shapes/script/script-util";
import { StickyNoteShapeUtil } from "@/lib/shapes/sticky-note/sticky-note-util";
import { StoryboardTableShapeUtil } from "@/lib/shapes/storyboard-table/storyboard-table-util";
import { SvgShapeUtil } from "@/lib/shapes/svg/svg-shape-util";
import { BerryonTextShapeUtil } from "@/lib/shapes/text/berryon-text-util";
import { VectorBoxShapeUtil } from "@/lib/shapes/vector-box";
import { BerryonVideoShapeUtil } from "@/lib/video-shape-util";

export const canvasShapeUtils = [
  VectorBoxShapeUtil,
  SvgShapeUtil,
  BerryonFrameShapeUtil,
  BerryonTextShapeUtil,
  BerryonImageShapeUtil,
  MockupShapeUtil,
  BerryonVideoShapeUtil,
  ScriptShapeUtil,
  StoryboardTableShapeUtil,
  StickyNoteShapeUtil,
];

const canvasFontUrl = getBrandFont("noto-sans-sc")!.url;

export const canvasAssetUrls = {
  fonts: {
    tldraw_draw: canvasFontUrl,
    tldraw_draw_bold: canvasFontUrl,
    tldraw_draw_italic: canvasFontUrl,
    tldraw_draw_italic_bold: canvasFontUrl,
    tldraw_mono: canvasFontUrl,
    tldraw_mono_bold: canvasFontUrl,
    tldraw_mono_italic: canvasFontUrl,
    tldraw_mono_italic_bold: canvasFontUrl,
    tldraw_sans: canvasFontUrl,
    tldraw_sans_bold: canvasFontUrl,
    tldraw_sans_italic: canvasFontUrl,
    tldraw_sans_italic_bold: canvasFontUrl,
    tldraw_serif: canvasFontUrl,
    tldraw_serif_bold: canvasFontUrl,
    tldraw_serif_italic: canvasFontUrl,
    tldraw_serif_italic_bold: canvasFontUrl,
  },
};
