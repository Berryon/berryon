/**
 * Shape Serializer for Agent
 * Converts tldraw shapes to a simplified format for LLM consumption
 */

import { CHARACTER_CARD_TYPE } from "@/lib/shapes/character-card/character-card-types";
import { STORYBOARD_CARD_TYPE } from "@/lib/shapes/storyboard-card/storyboard-card-types";
import type { Editor } from "tldraw";

export interface SimpleShape {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  props?: Record<string, unknown>;
}

export interface CharacterCardData {
  id: string;
  name: string;
  description: string;
  tags: string[];
  referenceImageUrls: string[];
}

export interface CanvasContext {
  shapes: SimpleShape[];
  selectedShapeIds: string[];
  viewportBounds: { x: number; y: number; w: number; h: number };
  characterCards: CharacterCardData[];
}

/**
 * Serialize all shapes on canvas for agent consumption
 * Rounds coordinates to integers to reduce token usage
 */
export function serializeShapesForAgent(editor: Editor): SimpleShape[] {
  const shapes = editor.getCurrentPageShapes();
  return shapes.map((shape) => {
    const bounds = editor.getShapeGeometry(shape).bounds;
    const result: SimpleShape = {
      id: shape.id,
      type: shape.type,
      x: Math.round(shape.x),
      y: Math.round(shape.y),
      w: Math.round(bounds.w),
      h: Math.round(bounds.h),
    };

    // Include relevant props based on shape type
    const props = extractRelevantProps(shape);
    if (props && Object.keys(props).length > 0) {
      result.props = props;
    }

    return result;
  });
}

/**
 * Extract character cards from canvas shapes
 */
export function extractCharacterCards(editor: Editor): CharacterCardData[] {
  const shapes = editor.getCurrentPageShapes();
  const cards: CharacterCardData[] = [];

  for (const shape of shapes) {
    if (shape.type === CHARACTER_CARD_TYPE) {
      const props = shape.props as {
        name?: string;
        description?: string;
        tags?: string[];
        referenceImageUrls?: string[];
      };
      cards.push({
        id: shape.id,
        name: props.name || "",
        description: props.description || "",
        tags: props.tags || [],
        referenceImageUrls: props.referenceImageUrls || [],
      });
    }
  }

  return cards;
}

/**
 * Build complete canvas context for agent
 */
export function buildCanvasContext(editor: Editor): CanvasContext {
  const viewportBounds = editor.getViewportPageBounds();
  return {
    shapes: serializeShapesForAgent(editor),
    selectedShapeIds: editor.getSelectedShapeIds().map(String),
    viewportBounds: {
      x: Math.round(viewportBounds.x),
      y: Math.round(viewportBounds.y),
      w: Math.round(viewportBounds.w),
      h: Math.round(viewportBounds.h),
    },
    characterCards: extractCharacterCards(editor),
  };
}

function extractRelevantProps(shape: { type: string; props: unknown }): Record<
  string,
  unknown
> | null {
  const props = shape.props as Record<string, unknown>;
  switch (shape.type) {
    case CHARACTER_CARD_TYPE:
      return {
        name: props.name,
        description: props.description,
        tags: props.tags,
      };
    case "image":
      return props.url ? { assetUrl: props.url } : null;
    case "video":
      return props.url ? { assetUrl: props.url } : null;
    case "text":
      return props.text ? { text: props.text } : null;
    case "script": {
      const content = typeof props.content === "string" ? props.content : "";
      return {
        title: props.title || "",
        // Truncate long scripts to avoid token bloat
        content: content.length > 500 ? `${content.slice(0, 500)}…` : content,
      };
    }
    case STORYBOARD_CARD_TYPE:
      return {
        title: props.title || "",
        description: props.description || "",
        dialogue: props.dialogue || "",
        shotType: props.shotType || "",
        status: props.status || "idle",
        order: props.order ?? 0,
        hasImage: !!props.imageUrl,
        hasVideo: !!props.videoUrl,
        stale: !!props.stale,
      };
    default:
      return null;
  }
}
