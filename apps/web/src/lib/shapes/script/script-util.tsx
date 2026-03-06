import { ScriptShapeComponent } from "@/components/canvas/script-shape-component";
import { HTMLContainer, Rectangle2d, ShapeUtil, type TLResizeInfo, resizeBox } from "tldraw";
import { scriptProps } from "./script-props";
import { SCRIPT_SHAPE_TYPE, type TLScriptShape } from "./script-types";

const DEFAULT_WIDTH = 400;
const DEFAULT_HEIGHT = 320;

export class ScriptShapeUtil extends ShapeUtil<TLScriptShape> {
  static override type = SCRIPT_SHAPE_TYPE;
  static override props = scriptProps;

  getDefaultProps(): TLScriptShape["props"] {
    return {
      w: DEFAULT_WIDTH,
      h: DEFAULT_HEIGHT,
      title: "",
      content: "",
      isGenerating: false,
    };
  }

  getGeometry(shape: TLScriptShape) {
    return new Rectangle2d({
      width: shape.props.w,
      height: shape.props.h,
      isFilled: true,
    });
  }

  component(shape: TLScriptShape) {
    return (
      <HTMLContainer id={shape.id}>
        <ScriptShapeComponent shape={shape} />
      </HTMLContainer>
    );
  }

  indicator(shape: TLScriptShape) {
    return <rect width={shape.props.w} height={shape.props.h} rx={12} />;
  }

  override canEdit() {
    return false;
  }

  override canResize() {
    return true;
  }

  override onResize(shape: TLScriptShape, info: TLResizeInfo<TLScriptShape>) {
    return resizeBox(shape, info);
  }
}
