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
