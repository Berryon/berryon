import type { TLBaseShape } from "tldraw";

export const SCRIPT_SHAPE_TYPE = "script" as const;

export type TLScriptShape = TLBaseShape<
  typeof SCRIPT_SHAPE_TYPE,
  {
    w: number;
    h: number;
    title: string;
    content: string;
  }
>;
