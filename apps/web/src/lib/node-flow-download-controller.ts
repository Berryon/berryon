/**
 * Serializes batches across the selection toolbar, group header and stack gallery to prevent
 * duplicate ZIP filenames and racing toasts. Entries track progress separately. The shared
 * busy flag disables entry points and repeated requests are ignored.
 */
type Listener = () => void;

let busy = false;
const listeners = new Set<Listener>();

export function isNodeFlowDownloadBusy(): boolean {
  return busy;
}

export function subscribeNodeFlowDownload(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // A bad subscriber must never wedge the gate (busy would otherwise stay true forever).
    }
  }
}

/** Runs the task when idle; resolves false (without running it) when another batch is active. */
export async function runNodeFlowDownload(task: () => Promise<void>): Promise<boolean> {
  if (busy) return false;
  busy = true;
  notify();
  try {
    await task();
    return true;
  } finally {
    busy = false;
    notify();
  }
}
