import { BaseBoxShapeUtil, HTMLContainer, resizeBox, type TLResizeInfo } from "tldraw";
import { StoryboardTableComponent } from "@/components/canvas/storyboard-table/storyboard-table-component";
import { storyboardTableProps } from "./storyboard-table-props";
import { STORYBOARD_TABLE_TYPE, type TLStoryboardTableShape } from "./storyboard-table-types";

const DEFAULT_WIDTH = 900;
const DEFAULT_HEIGHT = 400;

export class StoryboardTableShapeUtil extends BaseBoxShapeUtil<TLStoryboardTableShape> {
  static override type = STORYBOARD_TABLE_TYPE;
  static override props = storyboardTableProps;

  getDefaultProps(): TLStoryboardTableShape["props"] {
    return {
      w: DEFAULT_WIDTH,
      h: DEFAULT_HEIGHT,
      title: "",
      rows: [],
      characters: [],
      refImageIds: [],
    };
  }

  component(shape: TLStoryboardTableShape) {
    return (
      <HTMLContainer id={shape.id}>
        <StoryboardTableComponent shape={shape} />
      </HTMLContainer>
    );
  }

  indicator(shape: TLStoryboardTableShape) {
    return <rect width={shape.props.w} height={shape.props.h} rx={12} />;
  }

  override canEdit() {
    return true;
  }

  override canResize() {
    return true;
  }

  override onResize(shape: TLStoryboardTableShape, info: TLResizeInfo<TLStoryboardTableShape>) {
    return resizeBox(shape, info);
  }
}
