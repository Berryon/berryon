import { type RecordProps, T } from "tldraw";
import type { TLScriptShape } from "./script-types";

export const scriptProps: RecordProps<TLScriptShape> = {
  w: T.number,
  h: T.number,
  title: T.string,
  content: T.string,
  primaryArtifact: T.string.optional(),
  committedIdentity: T.string.optional(),
  committedConstraints: T.object({
    preserve: T.arrayOf(T.string),
    avoid: T.arrayOf(T.string),
  }).optional(),
};
