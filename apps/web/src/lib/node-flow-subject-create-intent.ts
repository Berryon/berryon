import { useSyncExternalStore } from "react";

/** One-shot request that asks the subject dialog to open a prefilled create draft. */
export interface NodeFlowSubjectCreateIntent {
  name: string;
  nonce: number;
}

let intent: NodeFlowSubjectCreateIntent | null = null;
let nonce = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Queues a create draft for the next subject-dialog mount (AS11 create from @ mention). */
export function requestNodeFlowSubjectCreate(name: string): void {
  nonce += 1;
  intent = { name, nonce };
  emit();
}

/** Clears a consumed request so later dialog opens do not reuse the prefilled name. */
export function resetNodeFlowSubjectCreate(): void {
  if (!intent) return;
  intent = null;
  emit();
}

/** Reads the pending request; the overlays consume and clear it. */
export function useNodeFlowSubjectCreateIntent(): NodeFlowSubjectCreateIntent | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => intent,
    () => null,
  );
}
