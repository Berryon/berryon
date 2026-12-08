export interface CanvasHistoryEntry {
  id: string;
  action: "add" | "update" | "remove" | "batch";
  summary: string;
  detail?: string;
  timestamp: number;
  undoStepsFromTip?: number;
}

export function pushCanvasHistoryEntry(
  entries: readonly CanvasHistoryEntry[],
  nextEntry: CanvasHistoryEntry,
  maxEntries = 40,
): CanvasHistoryEntry[] {
  return [nextEntry, ...entries].slice(0, Math.max(0, maxEntries));
}

type StoreChanges = {
  added: Record<string, unknown>;
  updated: Record<string, [unknown, unknown]>;
  removed: Record<string, unknown>;
};

export function summarizeStoreChanges(
  changes: StoreChanges,
): { action: CanvasHistoryEntry["action"]; summary: string; count: number } | null {
  const items: { action: "add" | "update" | "remove"; type: string }[] = [];
  function collect(action: "add" | "update" | "remove", record: unknown) {
    if (
      typeof record !== "object" ||
      !record ||
      !("typeName" in record) ||
      record.typeName !== "shape"
    )
      return;
    const type = "type" in record && typeof record.type === "string" ? record.type : "shape";
    items.push({ action, type });
  }
  for (const record of Object.values(changes.added)) collect("add", record);
  for (const [, record] of Object.values(changes.updated)) collect("update", record);
  for (const record of Object.values(changes.removed)) collect("remove", record);
  if (!items.length) return null;
  const first = items[0];
  const action = items.every((item) => item.action === first.action) ? first.action : "batch";
  const verb = { add: "Added", update: "Updated", remove: "Removed", batch: "Changed" }[action];
  const subject = items.length === 1 ? first.type : `${items.length} shapes`;
  return { action, summary: `${verb} ${subject}`, count: items.length };
}
