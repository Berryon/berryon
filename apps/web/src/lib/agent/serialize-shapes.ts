import type { Editor } from "tldraw";

const TYPOGRAPHY_TEXT_MAX_LENGTH = 240;

export interface SimpleShape {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  props?: Record<string, unknown>;
}

export interface CanvasContext {
  shapes: SimpleShape[];
  selectedShapeIds: string[];
  viewportBounds: { x: number; y: number; w: number; h: number };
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
  };
}

function extractRelevantProps(shape: { type: string; props: unknown }): Record<
  string,
  unknown
> | null {
  const props = shape.props as Record<string, unknown>;
  switch (shape.type) {
    case "image":
      return props.url ? { assetUrl: props.url } : null;
    case "video":
      return props.url ? { assetUrl: props.url } : null;
    case "text":
      return props.text ? { text: props.text } : null;
    case "typography":
      return extractTypographyProps(props);
    case "script": {
      const content = typeof props.content === "string" ? props.content : "";
      return {
        title: props.title || "",
        // Truncate long scripts to avoid token bloat
        content: content.length > 500 ? `${content.slice(0, 500)}…` : content,
      };
    }
    default:
      return null;
  }
}

function extractTypographyProps(props: Record<string, unknown>): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  addStringProp(out, props, "text", TYPOGRAPHY_TEXT_MAX_LENGTH);
  addStringProp(out, props, "role");
  addStringProp(out, props, "fontFamily");
  addNumberProp(out, props, "fontSize");
  addNumberProp(out, props, "fontWeight");
  addStringProp(out, props, "textAlign");
  addStringProp(out, props, "color");
  out.hasStroke = isEnabledStyle(props.stroke);
  out.hasShadow = isEnabledStyle(props.shadow);
  return Object.keys(out).length > 0 ? out : null;
}

function addStringProp(
  out: Record<string, unknown>,
  props: Record<string, unknown>,
  key: string,
  maxLength?: number,
) {
  const value = props[key];
  if (typeof value !== "string" || value.length === 0) return;
  out[key] = maxLength && value.length > maxLength ? `${value.slice(0, maxLength)}…` : value;
}

function addNumberProp(
  out: Record<string, unknown>,
  props: Record<string, unknown>,
  key: string,
) {
  const value = props[key];
  if (typeof value === "number") out[key] = value;
}

function isEnabledStyle(value: unknown): boolean {
  return Boolean(value && typeof value === "object" && (value as { enabled?: unknown }).enabled);
}
