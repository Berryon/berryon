import { chineseCopyFor } from "./response-language";

export interface AgentVisibleTextBoundary {
  internalShapeIds?: Iterable<string>;
  verifiedCompletionText?: string;
}

export function metadataPlaceholders(text: string) {
  return chineseCopyFor(text.replace(/\bshape:[A-Za-z0-9_-]+/g, " "))
    ? { element: "该元素", action: "该操作", replaced: "已被替代" }
    : { element: "this element", action: "this action", replaced: "replaced" };
}

export function stripKnownCanvasMetadata(
  text: string,
  boundary: AgentVisibleTextBoundary,
  placeholders = metadataPlaceholders(text),
): string {
  const { element, replaced } = placeholders;
  let sanitized = text
    .replace(/脚本卡(?:片)?/g, "文字卡片")
    .replace(/脚本\s*[/／]\s*定义卡/g, "文字定义卡")
    .replace(/\bsupersededByShapeId\b/gi, "")
    .replace(/\bsuperseded\b/gi, replaced)
    .replace(/\bshape\s*:\s*/gi, "");
  const ids = new Set<string>();
  for (const shapeId of boundary.internalShapeIds ?? []) {
    if (!shapeId) continue;
    const abbreviated = abbreviatedShapeIdPattern(shapeId, "g");
    if (abbreviated) sanitized = sanitized.replace(abbreviated, element);
    ids.add(shapeId);
    ids.add(shapeId.replace(/^shape:/, ""));
  }
  for (const shapeId of [...ids].sort((left, right) => right.length - left.length)) {
    sanitized = sanitized.replaceAll(`\`${shapeId}\``, element).replaceAll(shapeId, element);
  }
  return sanitized
    .replace(
      /[（(]\s*(?:script|image|video|note|text|脚本|图像?|视频|便签|文本)(?:\s*[,，]\s*(?:该元素|this element))?\s*[）)]/gi,
      "",
    )
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function abbreviatedShapeIdPattern(shapeId: string, flags = ""): RegExp | null {
  const bare = shapeId.replace(/^shape:/, "");
  if (bare.length < 8) return null;
  const prefixes = Array.from({ length: Math.min(12, bare.length) - 3 }, (_, index) =>
    bare.slice(0, index + 4),
  )
    .sort((left, right) => right.length - left.length)
    .map(escapeRegex);
  return new RegExp(`\\b(?:${prefixes.join("|")})(?:\\.{3}|…)(?=[\\s\`，,。.!！?？]|$)`, flags);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
