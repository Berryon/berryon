import { useLayoutEffect, useState } from "react";
import type { NodeFlowTimelineShotPlan } from "@/lib/node-flow-timeline";

export type BeginVoiceoverChange = (nodeId: string) => () => boolean;

/** One latest choice per shot, owned by the dock (or the standalone panel) across tab changes. */
export function useVoiceoverChanges(
  shots: readonly NodeFlowTimelineShotPlan[],
  shared?: BeginVoiceoverChange,
): BeginVoiceoverChange {
  const [latest] = useState(() => new Map<string, symbol>());
  useLayoutEffect(() => () => latest.clear(), [latest]);
  useLayoutEffect(() => {
    if (!latest.size) return;
    const present = new Set(shots.map((shot) => shot.nodeId));
    for (const id of latest.keys()) {
      if (!present.has(id)) latest.delete(id);
    }
  }, [latest, shots]);

  if (shared) return shared;
  return (nodeId) => {
    const choice = Symbol();
    latest.set(nodeId, choice);
    return () => latest.get(nodeId) === choice;
  };
}
