import { BaseBoxShapeUtil, HTMLContainer, resizeBox, type TLResizeInfo } from "tldraw";
import { MockupShapeComponent } from "@/components/canvas/mockup/mockup-shape-component";
import { useMockupStore } from "@/stores/use-mockup-store";
import { mockupProps } from "./mockup-props";
import { MOCKUP_SHAPE_TYPE, type TLMockupShape } from "./mockup-types";

const MIN_SIZE = 120;

export class MockupShapeUtil extends BaseBoxShapeUtil<TLMockupShape> {
  static override type = MOCKUP_SHAPE_TYPE;
  static override props = mockupProps;

  getDefaultProps(): TLMockupShape["props"] {
    return {
      w: 512,
      h: 512,
      baseUrl: "",
      name: "Mockup",
      sourceAssetId: "",
      naturalW: 512,
      naturalH: 512,
      decalsJson: "[]",
      surfaceMode: "loading",
    };
  }

  override isAspectRatioLocked() {
    return true;
  }

  override canResize() {
    return true;
  }

  override onResize(shape: TLMockupShape, info: TLResizeInfo<TLMockupShape>) {
    return resizeBox(shape, info, { minWidth: MIN_SIZE, minHeight: MIN_SIZE });
  }

  component(shape: TLMockupShape) {
    return (
      <HTMLContainer id={shape.id}>
        <MockupShapeComponent shape={shape} />
      </HTMLContainer>
    );
  }

  indicator(shape: TLMockupShape) {
    return <rect width={shape.props.w} height={shape.props.h} rx={12} ry={12} />;
  }

  override toSvg(shape: TLMockupShape) {
    const canvas = useMockupStore.getState().canvasRefs[shape.id];
    const href = canvas ? canvas.toDataURL("image/png") : shape.props.baseUrl;
    return (
      <image
        href={href}
        x={0}
        y={0}
        width={shape.props.w}
        height={shape.props.h}
        preserveAspectRatio="xMidYMid slice"
      />
    );
  }
}
