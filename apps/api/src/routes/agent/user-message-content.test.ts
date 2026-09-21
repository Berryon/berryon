import { describe, expect, it } from "vitest";
import { getProductSkillDefinition, getProductSkillMetadata } from "./skill-registry";
import { normalizeUserMessage } from "./user-message-content";

const emptyCanvasContext = {
  shapes: [],
  selectedShapeIds: [],
  viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
};

describe("normalizeUserMessage", () => {
  it("compiles ordered composer segments into matching prompt, references, and history", () => {
    const normalized = normalizeUserMessage({
      message: "Legacy message should not be used",
      referenceImages: ["https://cdn.berryon.art/legacy.webp"],
      content: [
        { type: "text", content: "Use " },
        {
          type: "references",
          items: [
            {
              id: "product",
              url: "https://cdn.berryon.art/product.webp",
              label: "Product",
            },
          ],
        },
        { type: "text", content: " first, then " },
        {
          type: "references",
          items: [
            {
              id: "layout",
              url: "https://cdn.berryon.art/layout.webp",
              label: "Layout",
            },
          ],
        },
        { type: "text", content: "." },
      ],
      canvasContext: emptyCanvasContext,
    });

    expect(normalized.message).toBe("Use @Product first, then @Layout.");
    expect(normalized.referenceImages).toEqual([
      "https://cdn.berryon.art/product.webp",
      "https://cdn.berryon.art/layout.webp",
    ]);
    expect(normalized.persistedContent).toEqual([
      { type: "text", content: "Use " },
      {
        type: "references",
        items: [
          {
            id: "composer:product",
            source: "attached",
            mediaType: "image",
            url: "https://cdn.berryon.art/product.webp",
            label: "Product",
          },
        ],
      },
      { type: "text", content: " first, then " },
      {
        type: "references",
        items: [
          {
            id: "composer:layout",
            source: "attached",
            mediaType: "image",
            url: "https://cdn.berryon.art/layout.webp",
            label: "Layout",
          },
        ],
      },
      { type: "text", content: "." },
    ]);
  });

  it("keeps the legacy message and selected-shape reference behavior", () => {
    const normalized = normalizeUserMessage({
      message: "Use these references",
      referenceImages: ["https://cdn.berryon.art/uploaded.webp"],
      content: undefined,
      canvasContext: {
        ...emptyCanvasContext,
        shapes: [
          {
            id: "shape:selected",
            type: "video",
            x: 0,
            y: 0,
            w: 1280,
            h: 720,
            props: { videoUrl: "https://cdn.berryon.art/selected.mp4" },
          },
        ],
        selectedShapeIds: ["shape:selected"],
      },
    });

    expect(normalized.message).toBe("Use these references");
    expect(normalized.referenceImages).toEqual(["https://cdn.berryon.art/uploaded.webp"]);
    expect(normalized.persistedContent).toEqual([
      { type: "text", content: "Use these references" },
      {
        type: "references",
        items: [
          {
            id: "attached:1",
            source: "attached",
            mediaType: "image",
            url: "https://cdn.berryon.art/uploaded.webp",
            label: "Reference 1",
          },
          {
            id: "shape:selected",
            source: "selected_shape",
            mediaType: "video",
            shapeId: "shape:selected",
            url: "https://cdn.berryon.art/selected.mp4",
            label: "video",
          },
        ],
      },
    ]);
  });

  it("falls back to the selected canvas image when composer references are absent", () => {
    const normalized = normalizeUserMessage({
      content: [{ type: "text", content: "Clean the background." }],
      canvasContext: {
        ...emptyCanvasContext,
        shapes: [
          {
            id: "shape:original",
            type: "image",
            x: 0,
            y: 0,
            w: 512,
            h: 512,
            props: { assetUrl: "https://cdn.berryon.art/original.webp" },
          },
        ],
        selectedShapeIds: ["shape:original"],
      },
    });

    expect(normalized.referenceImages).toEqual(["https://cdn.berryon.art/original.webp"]);
    expect(normalized.persistedContent).toEqual([
      { type: "text", content: "Clean the background." },
      {
        type: "references",
        items: [
          {
            id: "shape:original",
            source: "selected_shape",
            mediaType: "image",
            shapeId: "shape:original",
            url: "https://cdn.berryon.art/original.webp",
            label: "image",
          },
        ],
      },
    ]);
  });

  it("keeps explicit composer references authoritative over canvas selection", () => {
    const normalized = normalizeUserMessage({
      content: [
        { type: "text", content: "Clean " },
        {
          type: "references",
          items: [
            {
              id: "original",
              url: "https://cdn.berryon.art/original.webp",
              label: "Original",
            },
          ],
        },
      ],
      canvasContext: {
        ...emptyCanvasContext,
        shapes: [
          {
            id: "shape:anime",
            type: "image",
            x: 0,
            y: 0,
            w: 512,
            h: 512,
            props: { assetUrl: "https://cdn.berryon.art/anime.webp" },
          },
        ],
        selectedShapeIds: ["shape:anime"],
      },
    });

    expect(normalized.referenceImages).toEqual(["https://cdn.berryon.art/original.webp"]);
    expect(normalized.persistedContent).toEqual([
      { type: "text", content: "Clean " },
      {
        type: "references",
        items: [
          {
            id: "composer:original",
            source: "attached",
            mediaType: "image",
            url: "https://cdn.berryon.art/original.webp",
            label: "Original",
          },
        ],
      },
    ]);
  });

  it("does not add canvas fallback references without a selected image URL", () => {
    const normalized = normalizeUserMessage({
      content: [{ type: "text", content: "Create a fresh poster." }],
      canvasContext: {
        ...emptyCanvasContext,
        shapes: [
          { id: "shape:text", type: "text", x: 0, y: 0, w: 100, h: 40 },
          { id: "shape:image", type: "image", x: 0, y: 50, w: 100, h: 100 },
        ],
        selectedShapeIds: ["shape:text", "shape:image"],
      },
    });

    expect(normalized.referenceImages).toEqual([]);
    expect(normalized.persistedContent).toEqual([
      { type: "text", content: "Create a fresh poster." },
    ]);
  });

  it("serializes known skills as registry metadata while preserving mixed order", () => {
    const normalized = normalizeUserMessage({
      content: [
        { type: "text", content: "Before " },
        { type: "skill", skillId: "photo-to-crayon" },
        { type: "text", content: " after" },
        { type: "skill", skillId: "unknown-skill" },
      ],
      canvasContext: emptyCanvasContext,
    });
    const skill = getProductSkillDefinition("photo-to-crayon")!;
    expect(normalized.message).toBe("Before @Crayon Drawing after@unknown-skill");
    expect(normalized.persistedContent).toEqual([
      { type: "text", content: "Before " },
      { type: "skill", skill: getProductSkillMetadata([skill])[0] },
      { type: "text", content: " after" },
    ]);
    expect(normalized.persistedContent).not.toContainEqual({
      type: "skill",
      skill: expect.objectContaining({ id: "unknown-skill" }),
    });
  });
});
