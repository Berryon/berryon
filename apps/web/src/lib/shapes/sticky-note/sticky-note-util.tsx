import { BaseBoxShapeUtil, HTMLContainer, resizeBox, type TLResizeInfo } from "tldraw";
import { StickyNoteShapeComponent } from "@/components/canvas/sticky-note/sticky-note-component";
import { DEFAULT_STICKY_NOTE_COLOR } from "./sticky-note-colors";
import { stickyNoteProps } from "./sticky-note-props";
import {
  DEFAULT_STICKY_NOTE_FONT_SIZE,
  STICKY_NOTE_SHAPE_TYPE,
  type TLStickyNoteShape,
} from "./sticky-note-types";

const DEFAULT_SIZE = 200;
const MIN_WIDTH = 100;
const MIN_HEIGHT = 60;

export class StickyNoteShapeUtil extends BaseBoxShapeUtil<TLStickyNoteShape> {
  static override type = STICKY_NOTE_SHAPE_TYPE;
  static override props = stickyNoteProps;

  getDefaultProps(): TLStickyNoteShape["props"] {
    return {
      w: DEFAULT_SIZE,
      h: DEFAULT_SIZE,
      color: DEFAULT_STICKY_NOTE_COLOR,
      content: "",
      fontSize: DEFAULT_STICKY_NOTE_FONT_SIZE,
    };
  }

  component(shape: TLStickyNoteShape) {
    return (
      <HTMLContainer id={shape.id}>
        <StickyNoteShapeComponent shape={shape} />
      </HTMLContainer>
    );
  }

  indicator(shape: TLStickyNoteShape) {
    return <rect width={shape.props.w} height={shape.props.h} />;
  }

  override canEdit() {
    return true;
  }

  override canResize() {
    return true;
  }

  override onResize(shape: TLStickyNoteShape, info: TLResizeInfo<TLStickyNoteShape>) {
    return resizeBox(shape, info, { minWidth: MIN_WIDTH, minHeight: MIN_HEIGHT });
  }
}
