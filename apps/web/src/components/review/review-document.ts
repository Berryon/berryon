type LoadSnapshotInput = Parameters<typeof import("tldraw").loadSnapshot>[1];
type ReviewDocument = NonNullable<Extract<LoadSnapshotInput, { document?: unknown }>["document"]>;

export function createReviewDocumentSnapshot(document: unknown): LoadSnapshotInput | null {
  if (document === null || typeof document !== "object") return null;
  const candidate = document as Record<string, unknown>;
  if (
    candidate.store === null ||
    typeof candidate.store !== "object" ||
    candidate.schema === null ||
    typeof candidate.schema !== "object"
  ) {
    return null;
  }
  return { document: document as unknown as ReviewDocument };
}
