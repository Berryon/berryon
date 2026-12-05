/**
 * OR12 batch result organization preference: "tile" keeps the legacy behaviour where every extra
 * result of a multi-result run becomes its own node; "stack" groups those extra result nodes into a
 * collapsed stack. The preference only affects future result application, never existing nodes.
 */
export type NodeFlowBatchResultMode = "tile" | "stack";

export const NODE_FLOW_DEFAULT_BATCH_RESULT_MODE: NodeFlowBatchResultMode = "tile";

const STORAGE_KEY = "berryon:node-flow:batch-result-mode:v1";
const listeners = new Set<() => void>();

type PreferenceStorage = Pick<Storage, "getItem" | "setItem">;

function resolveStorage(): PreferenceStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function parseNodeFlowBatchResultMode(value: unknown): NodeFlowBatchResultMode | null {
  return value === "tile" || value === "stack" ? value : null;
}

/** Reads the persisted mode; damaged/missing storage falls back to the default. */
export function readNodeFlowBatchResultMode(
  storage: PreferenceStorage | null = resolveStorage(),
): NodeFlowBatchResultMode {
  if (!storage) return NODE_FLOW_DEFAULT_BATCH_RESULT_MODE;
  try {
    return (
      parseNodeFlowBatchResultMode(storage.getItem(STORAGE_KEY)) ??
      NODE_FLOW_DEFAULT_BATCH_RESULT_MODE
    );
  } catch {
    return NODE_FLOW_DEFAULT_BATCH_RESULT_MODE;
  }
}

/** Persists the mode and notifies same-tab subscribers. Returns false when storage rejects it. */
export function writeNodeFlowBatchResultMode(
  mode: NodeFlowBatchResultMode,
  storage: PreferenceStorage | null = resolveStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, mode);
  } catch {
    return false;
  }
  for (const listener of listeners) listener();
  return true;
}

export function subscribeNodeFlowBatchResultMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
