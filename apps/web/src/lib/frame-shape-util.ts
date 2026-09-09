import { FrameShapeUtil, Group2d, type TLFrameShape } from "tldraw";
import { isSketchBoard } from "./sketch-board";

class SketchBoardGeometry extends Group2d {
  override distanceToPoint(...args: Parameters<Group2d["distanceToPoint"]>) {
    // Native frame selection requires distance zero. Keep hitTestPoint hollow:
    // filling the body also makes an eraser click delete all frame descendants.
    if (super.hitTestPoint(args[0], 0, true)) return 0;
    return super.distanceToPoint(...args);
  }
}

export class BerryonFrameShapeUtil extends FrameShapeUtil {
  override getGeometry(shape: TLFrameShape) {
    const geometry = super.getGeometry(shape);
    if (!isSketchBoard(shape) || !(geometry instanceof Group2d)) return geometry;
    return new SketchBoardGeometry({ children: geometry.children });
  }
}
