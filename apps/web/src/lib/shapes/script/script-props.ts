import { type RecordProps, T } from "tldraw";
import type { TLScriptShape } from "./script-types";

export const scriptProps: RecordProps<TLScriptShape> = {
  w: T.number,
  h: T.number,
  title: T.string,
  content: T.string,
  isGenerating: T.boolean,
};
