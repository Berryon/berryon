import { describe, expect, it } from "vitest";
import { normalizeRecognizeToolInput } from "./recognize-point-utils";

describe("normalizeRecognizeToolInput", () => {
  it("deduplicates candidates, clamps bounding boxes, and preserves primaryLabel", () => {
    const result = normalizeRecognizeToolInput({
      primaryLabel: "white ceramic mug",
      candidates: [
        { label: "White Ceramic Mug", bbox: { x: -0.1, y: 0.2, width: 0.6, height: 1.5 } },
        { label: "white ceramic mug" },
        { label: "table", bbox: { x: 0.0, y: 0.7, width: 0.9, height: 0.3 } },
      ],
    });

    expect(result.objectLabel).toBe("white ceramic mug");
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates[0]).toEqual({
      label: "White Ceramic Mug",
      bbox: { x: 0, y: 0.2, width: 0.6, height: 0.8 },
    });
    expect(result.candidates[1]).toEqual({
      label: "table",
      bbox: { x: 0, y: 0.7, width: 0.9, height: 0.3 },
    });
  });

  it("prepends primaryLabel when absent from candidates", () => {
    const result = normalizeRecognizeToolInput({
      primaryLabel: "hoodie",
      candidates: [{ label: "person" }],
    });

    expect(result.objectLabel).toBe("hoodie");
    expect(result.candidates.map((item) => item.label)).toEqual(["hoodie", "person"]);
  });

  it("handles malformed or empty payloads gracefully", () => {
    expect(normalizeRecognizeToolInput(null)).toEqual({ objectLabel: null, candidates: [] });
    expect(normalizeRecognizeToolInput({ candidates: [{ label: "   " }] })).toEqual({
      objectLabel: null,
      candidates: [],
    });
  });
});
