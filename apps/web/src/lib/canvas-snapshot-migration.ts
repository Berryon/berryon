function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object");
}

function isTypographyShapeRecord(record: unknown): record is { id?: unknown } {
  return isRecord(record) && record.typeName === "shape" && record.type === "typography";
}

function referencesShape(record: unknown, shapeIds: ReadonlySet<string>): boolean {
  if (!isRecord(record) || record.typeName !== "binding") return false;
  const fromId = typeof record.fromId === "string" ? record.fromId : null;
  const toId = typeof record.toId === "string" ? record.toId : null;
  return Boolean((fromId && shapeIds.has(fromId)) || (toId && shapeIds.has(toId)));
}

export function removeTypographyShapesFromSnapshot<T>(snapshot: T): {
  snapshot: T;
  removedCount: number;
} {
  if (!isRecord(snapshot)) return { snapshot, removedCount: 0 };

  const document = snapshot.document;
  if (!isRecord(document) || !isRecord(document.store)) return { snapshot, removedCount: 0 };

  const typographyShapeIds = new Set<string>();
  for (const [recordId, record] of Object.entries(document.store)) {
    if (!isTypographyShapeRecord(record)) continue;
    typographyShapeIds.add(typeof record.id === "string" ? record.id : recordId);
  }

  if (typographyShapeIds.size === 0) return { snapshot, removedCount: 0 };

  const nextStore: Record<string, unknown> = {};
  for (const [recordId, record] of Object.entries(document.store)) {
    if (isTypographyShapeRecord(record)) continue;
    if (referencesShape(record, typographyShapeIds)) continue;
    nextStore[recordId] = record;
  }

  return {
    snapshot: {
      ...snapshot,
      document: {
        ...document,
        store: nextStore,
      },
    } as T,
    removedCount: typographyShapeIds.size,
  };
}
