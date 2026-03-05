import type { TLShape } from "tldraw";

export const SCRIPT_SHAPE_TYPE = "script" as const;

declare module "tldraw" {
  export interface TLGlobalShapePropsMap {
    [SCRIPT_SHAPE_TYPE]: {
      w: number;
      h: number;
      title: string;
      content: string;
      isGenerating: boolean;
    };
  }
}

export type TLScriptShape = TLShape<typeof SCRIPT_SHAPE_TYPE>;
