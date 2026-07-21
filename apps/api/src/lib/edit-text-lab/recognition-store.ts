import type { EditTextLabRecognitionSnapshot } from "@repo/shared";

const DEFAULT_CAPACITY = 100;
const RECOGNITION_TTL_MS = 30 * 60 * 1000;

type StoredRecognition = {
  snapshot: EditTextLabRecognitionSnapshot;
  expiresAt: number;
};

export type RecognitionResolution =
  | { status: "found"; snapshot: EditTextLabRecognitionSnapshot }
  | { status: "missing" }
  | { status: "expired" };

export class EditTextLabRecognitionStore {
  private readonly capacity: number;
  private readonly clock: () => number;
  private readonly entries = new Map<string, StoredRecognition>();

  constructor({
    capacity = DEFAULT_CAPACITY,
    clock = Date.now,
  }: { capacity?: number; clock?: () => number } = {}) {
    this.capacity = capacity;
    this.clock = clock;
  }

  put(snapshot: EditTextLabRecognitionSnapshot): void {
    this.entries.delete(snapshot.recognitionId);
    this.entries.set(snapshot.recognitionId, {
      snapshot,
      expiresAt: this.clock() + RECOGNITION_TTL_MS,
    });
    while (this.entries.size > this.capacity) {
      const oldest = this.entries.keys().next().value;
      if (!oldest) return;
      this.entries.delete(oldest);
    }
  }

  resolve(recognitionId: string): RecognitionResolution {
    const entry = this.entries.get(recognitionId);
    if (!entry) return { status: "missing" };
    if (entry.expiresAt <= this.clock()) {
      this.entries.delete(recognitionId);
      return { status: "expired" };
    }
    return { status: "found", snapshot: entry.snapshot };
  }
}

export { RECOGNITION_TTL_MS };
