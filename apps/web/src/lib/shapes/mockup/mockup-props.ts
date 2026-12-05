import { type RecordProps, T } from "tldraw";
import type { MockupSurfaceMode, TLMockupShape } from "./mockup-types";

const surfaceModeValidator = T.setEnum(
  new Set<MockupSurfaceMode>(["loading", "ai-depth", "client-fallback"]),
);

export const mockupProps: RecordProps<TLMockupShape> = {
  w: T.number,
  h: T.number,
  baseUrl: T.string,
  name: T.string,
  sourceAssetId: T.string,
  naturalW: T.number,
  naturalH: T.number,
  decalsJson: T.string,
  surfaceMode: surfaceModeValidator,
};
