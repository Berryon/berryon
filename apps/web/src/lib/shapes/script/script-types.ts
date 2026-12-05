import type { TLBaseShape } from "tldraw";

export const SCRIPT_SHAPE_TYPE = "script" as const;

export interface ScriptCommittedConstraints {
  preserve: string[];
  avoid: string[];
}

export type TLScriptShape = TLBaseShape<
  typeof SCRIPT_SHAPE_TYPE,
  {
    w: number;
    h: number;
    title: string;
    content: string;
    primaryArtifact?: string;
    committedIdentity?: string;
    committedConstraints?: ScriptCommittedConstraints;
  }
>;
