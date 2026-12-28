import { useEffect, useState } from "react";
import type { ProjectSaveStatus } from "@/components/canvas/canvas-project-menu-frame";

export type NodeFlowSaveState = "saving" | "saved" | "failed";

const SLOW_SAVE_MS = 3000;

export function useNodeFlowSaveStatus(state: NodeFlowSaveState | null): ProjectSaveStatus {
  const [slow, setSlow] = useState(false);
  const saving = state === "saving";
  useEffect(() => {
    if (!saving) return;
    const timer = setTimeout(() => setSlow(true), SLOW_SAVE_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [saving]);
  if (state === "failed") return "error";
  return saving && slow ? "saving" : "idle";
}
