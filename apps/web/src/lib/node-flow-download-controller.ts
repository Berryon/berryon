/**
 * Process-wide download gate shared by every canvas download entry point (selection toolbar,
 * group header, stack gallery). Each entry point owns its own progress state, but only one batch
 * may transfer at a time: parallel batches would trigger two ZIP downloads with the same file name
 * and racing outcome toasts. A second request while busy is ignored (the buttons are disabled
 * through the shared busy flag).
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
