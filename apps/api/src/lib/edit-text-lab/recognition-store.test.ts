import type { EditTextLabRecognitionSnapshot } from "@repo/shared";
import { describe, expect, it } from "vitest";

import { EditTextLabRecognitionStore } from "./recognition-store";

function snapshot(recognitionId: string): EditTextLabRecognitionSnapshot {
  return {
    recognitionId,
    status: "succeeded",
    errorCode: null,
    sampleId: "wellness-packaging",
    sourceUrl: "https://img.example/source.png",
    sourceSha256: "a".repeat(64),
    dimensions: { width: 1024, height: 1024 },
    providerRequestId: "ocr-request",
    durationMs: 10,
    regions: [],
  };
}

describe("Edit Text Lab recognition store", () => {
  it("keeps successful and failed snapshots in insertion order up to its capacity", () => {
    const now = 0;
    const store = new EditTextLabRecognitionStore({ capacity: 2, clock: () => now });
    store.put(snapshot("one"));
    store.put({ ...snapshot("two"), status: "failed", errorCode: "OCR_FAILED" });
    store.put(snapshot("three"));

    expect(store.resolve("one")).toEqual({ status: "missing" });
    expect(store.resolve("two")).toMatchObject({ status: "found", snapshot: { status: "failed" } });
    expect(store.resolve("three")).toMatchObject({ status: "found" });
  });

  it("distinguishes expired from missing snapshots with an injected 30-minute clock", () => {
    let now = 0;
    const store = new EditTextLabRecognitionStore({ clock: () => now });
    store.put(snapshot("expires"));
    now = 30 * 60 * 1000 - 1;
    expect(store.resolve("expires")).toMatchObject({ status: "found" });
    now += 1;
    expect(store.resolve("expires")).toEqual({ status: "expired" });
    expect(store.resolve("never-seen")).toEqual({ status: "missing" });
  });
});
