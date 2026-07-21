import { describe, expect, it } from "vitest";

import { recognizeEditTextLabImage } from "./ocr";

describe("Edit Text Lab Florence OCR adapter", () => {
  it("uses the fixed endpoint and converts quad boxes to six-decimal normalized regions", async () => {
    const calls: Array<{ endpoint: string; options: unknown }> = [];
    const result = await recognizeEditTextLabImage(
      "https://img.example/source.png",
      { width: 1024, height: 512 },
      {
        subscribe: async (endpoint, options) => {
          calls.push({ endpoint, options });
          return {
            requestId: "fal-ocr-123",
            data: {
              results: {
                quad_boxes: [
                  { x: 102, y: 51, w: 205, h: 102, label: "  Cafe\u0301  " },
                  { x: 0, y: 0, w: 16, h: 16, label: "second" },
                ],
              },
            },
          };
        },
        clock: (() => {
          let now = 1000;
          return () => {
            now += 25;
            return now;
          };
        })(),
      },
    );

    expect(calls).toEqual([
      {
        endpoint: "fal-ai/florence-2-large/ocr-with-region",
        options: { input: { image_url: "https://img.example/source.png" } },
      },
    ]);
    expect(result).toMatchObject({
      providerRequestId: "fal-ocr-123",
      durationMs: 25,
    });
    expect(result.regions).toEqual([
      {
        id: "ocr-0",
        providerIndex: 0,
        text: "  Café  ",
        confidence: null,
        polygon: [
          { x: 0.099609, y: 0.099609 },
          { x: 0.299805, y: 0.099609 },
          { x: 0.299805, y: 0.298828 },
          { x: 0.099609, y: 0.298828 },
        ],
        bbox: { x: 0.099609, y: 0.099609, width: 0.200195, height: 0.199219 },
      },
      {
        id: "ocr-1",
        providerIndex: 1,
        text: "second",
        confidence: null,
        polygon: [
          { x: 0, y: 0 },
          { x: 0.015625, y: 0 },
          { x: 0.015625, y: 0.03125 },
          { x: 0, y: 0.03125 },
        ],
        bbox: { x: 0, y: 0, width: 0.015625, height: 0.03125 },
      },
    ]);
  });

  it("rejects malformed, zero-area, and materially out-of-bounds provider boxes", async () => {
    const cases = [
      { x: 0, y: 0, w: 0, h: 10, label: "zero" },
      { x: 0, y: 0, w: 10, h: 10, label: 42 },
      { x: -2, y: 0, w: 10, h: 10, label: "outside" },
      { x: 100, y: 0, w: 2, h: 10, label: "outside" },
    ];

    for (const quadBox of cases) {
      await expect(
        recognizeEditTextLabImage(
          "https://img.example/source.png",
          { width: 100, height: 100 },
          {
            subscribe: async () => ({
              data: { results: { quad_boxes: [quadBox] } },
              requestId: "bad",
            }),
          },
        ),
      ).rejects.toThrow();
    }
  });

  it("clamps only tiny floating-point boundary error and preserves provider order IDs", async () => {
    const result = await recognizeEditTextLabImage(
      "https://img.example/source.png",
      { width: 100, height: 100 },
      {
        subscribe: async () => ({
          requestId: "edge",
          data: {
            results: {
              quad_boxes: [
                { x: -0.0000001, y: 0, w: 100.0000001, h: 10, label: "first" },
                { x: 20, y: 20, w: 10, h: 10, label: "third" },
              ],
            },
          },
        }),
      },
    );

    expect(result.regions.map((region) => region.id)).toEqual(["ocr-0", "ocr-1"]);
    expect(result.regions[0].bbox).toEqual({ x: 0, y: 0, width: 1, height: 0.1 });
  });

  it("filters whitespace-only labels while preserving original provider indices", async () => {
    const result = await recognizeEditTextLabImage(
      "https://img.example/source.png",
      { width: 100, height: 100 },
      {
        subscribe: async () => ({
          requestId: "filtered",
          data: {
            results: {
              quad_boxes: [
                { x: 0, y: 0, w: 10, h: 10, label: " \n\t " },
                { x: 20, y: 20, w: 10, h: 10, label: "Cafe\u0301" },
              ],
            },
          },
        }),
      },
    );

    expect(result.regions).toHaveLength(1);
    expect(result.regions[0]).toMatchObject({
      id: "ocr-1",
      providerIndex: 1,
      text: "Café",
    });
  });

  it("removes Florence sequence sentinels from the start of labels", async () => {
    const result = await recognizeEditTextLabImage(
      "https://img.example/source.png",
      { width: 100, height: 100 },
      {
        subscribe: async () => ({
          requestId: "sentinel",
          data: {
            results: {
              quad_boxes: [{ x: 10, y: 10, w: 30, h: 20, label: "</s>CALM" }],
            },
          },
        }),
      },
    );

    expect(result.regions[0].text).toBe("CALM");
  });

  it("returns an empty successful result when every provider label is whitespace", async () => {
    const result = await recognizeEditTextLabImage(
      "https://img.example/source.png",
      { width: 100, height: 100 },
      {
        subscribe: async () => ({
          requestId: "manual-fallback",
          data: {
            results: {
              quad_boxes: [
                { x: 0, y: 0, w: 10, h: 10, label: " " },
                { x: 20, y: 20, w: 10, h: 10, label: "\n" },
              ],
            },
          },
        }),
      },
    );

    expect(result).toMatchObject({
      regions: [],
      providerRequestId: "manual-fallback",
    });
  });
});
