/**
 * Pure data helpers for the Layers panel.
 *
 * No React, no tldraw runtime imports — only types. All functions are
 * deterministic given their inputs. Consumers (the React hook) own
 * subscription lifecycles and re-render scheduling.
 */

import type { TFunction } from "i18next";
import type { Editor, TLAsset, TLAssetId, TLImageShape, TLShape, TLVideoShape } from "tldraw";
import { buildCdnVideoPosterUrl } from "@/lib/cdn-transform";
import type { ImageMeta } from "@/lib/image-assets";

/** Every canvas shape participates in the same stacking tree. */
export type LayerType = "image" | "video" | "text" | "group" | "shape";

/** Normalized row data rendered by the panel. */
export interface LayerItem {
  id: TLShape["id"];
  parentId: TLShape["parentId"];
  depth: number;
  ancestorHidden: boolean;
  ancestorLocked: boolean;
  type: LayerType;
  /** Non-empty after fallback. Always safe to render. */
  name: string;
  /** Resolved thumbnail URL for image/video; null for text or when asset is missing. */
  thumbnailUrl: string | null;
  /**
   * True when the shape is visually hidden on the canvas. Mapped from
   * `shape.opacity === 0`. Orthogonal to `isLocked`.
   */
  isHidden: boolean;
  /**
   * True when the shape is locked on the canvas (cannot be selected/dragged
   * on the canvas itself). Mapped from `shape.isLocked`. Orthogonal to
   * `isHidden` — the two toggles never affect each other.
   */
  isLocked: boolean;
}

/** Truncate long names so rows stay single-line without relying on CSS ellipsis alone. */
const NAME_MAX_LENGTH = 40;

/** Minimal tldraw rich-text node shape — covers the TipTap JSON tree we receive. */
interface RichTextNode {
  type?: string;
  text?: string;
  content?: RichTextNode[];
}

/**
 * Detect the row presentation, retaining other canvas objects as generic shapes.
 * Driven purely by `shape.type`; no prop inspection required.
 */
export function getLayerType(shape: Pick<TLShape, "type">): LayerType {
  if (shape.type === "image") return "image";
  if (shape.type === "video") return "video";
  if (shape.type === "text") return "text";
  if (shape.type === "group") return "group";
  return "shape";
}

/**
 * Build an asset lookup Map from the editor's current asset list.
 *
 * Exposed so callers can build the map once per update cycle, not per shape.
 */
export function buildAssetMap(assets: readonly TLAsset[]): Map<TLAssetId, TLAsset> {
  const map = new Map<TLAssetId, TLAsset>();
  for (const asset of assets) {
    map.set(asset.id, asset);
  }
  return map;
}

/**
 * Resolve the thumbnail URL for a shape.
 *
 * - image/video: look up the attached asset and return its `src` (null if the
 *   asset is absent — e.g. migrated canvases with a dangling assetId).
 * - text: always null (the UI draws a type glyph).
 */
export function getLayerThumbnailUrl(
  shape: TLShape,
  type: LayerType,
  assets: Map<TLAssetId, TLAsset>,
): string | null {
  if (type !== "image" && type !== "video") return null;

  const assetId = (shape as TLImageShape | TLVideoShape).props.assetId;
  if (!assetId) return null;

  const asset = assets.get(assetId);
  if (!asset) return null;

  const src = (asset.props as { src?: string | null }).src;
  if (!src) return null;
  if (type === "video") return buildCdnVideoPosterUrl(src, { preset: "tiny" });
  return src;
}

/**
 * Extract plain text from a tldraw rich-text tree.
 *
 * tldraw ships `renderPlaintextFromRichText` but it requires an `Editor`
 * instance. For a pure helper we walk the TipTap JSON ourselves: collect every
 * `text` leaf and join top-level blocks with newlines (matching tldraw's own
 * `blockSeparator: "\n"`).
 *
 * Scope: only top-level block boundaries produce separators. Inline
 * `hardBreak` / non-paragraph block nodes nested deeper do not emit a visual
 * break. Canvas-authored text shapes cannot produce those (tldraw rewires
 * Shift-Enter to Enter), so the simplification is safe for the display-name
 * use case. Programmatically imported richText with hardBreaks will
 * concatenate without a newline.
 */
function extractPlainTextFromRichText(richText: unknown): string {
  if (!richText || typeof richText !== "object") return "";
  const root = richText as RichTextNode;
  if (!Array.isArray(root.content)) return "";

  const blockTexts: string[] = [];
  for (const block of root.content) {
    blockTexts.push(collectNodeText(block));
  }
  return blockTexts.join("\n");
}

function collectNodeText(node: RichTextNode | undefined): string {
  if (!node) return "";
  if (typeof node.text === "string") return node.text;
  if (!Array.isArray(node.content)) return "";

  let out = "";
  for (const child of node.content) {
    out += collectNodeText(child);
  }
  return out;
}

/** Trim and truncate a display string; returns empty when nothing visible remains. */
function normalizeDisplayName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return "";
  if (trimmed.length <= NAME_MAX_LENGTH) return trimmed;
  return `${trimmed.slice(0, NAME_MAX_LENGTH)}…`;
}

/**
 * Resolve a display name for a shape, falling back to a type-specific i18n
 * key when the raw source is empty or whitespace-only.
 *
 * - image/video: prefer `shape.meta.name` (set via `ImageMeta`).
 * - text: extract plain text from `shape.props.richText`.
 */
export function getLayerDisplayName(shape: TLShape, type: LayerType, t: TFunction): string {
  let raw = "";

  if (typeof shape.meta?.name === "string" && shape.meta.name.trim()) {
    return normalizeDisplayName(shape.meta.name);
  }
  // Frames (including Sketch boards) keep their visible title in `props.name`.
  const propsName = (shape.props as { name?: unknown }).name;
  if (typeof propsName === "string" && propsName.trim()) {
    return normalizeDisplayName(propsName);
  }
  if (type === "image" || type === "video") {
    const meta = (shape.meta ?? {}) as ImageMeta;
    raw = typeof meta.name === "string" ? meta.name : "";
  } else {
    // type === "text"
    const richText = (shape.props as { richText?: unknown }).richText;
    raw = extractPlainTextFromRichText(richText);
  }

  const normalized = normalizeDisplayName(raw);
  if (normalized.length > 0) return normalized;

  // Fallback keys — defined in apps/web/src/locales/{lang}/canvas.ts by Task 2.
  return t(`layers.untitled.${type}`);
}

/**
 * Build the full `LayerItem[]` for the current page in topmost-first order.
 *
 * Non-supported shape types are filtered out. Asset lookup is built once here
 * rather than per-shape so the cost stays O(n + m) not O(n * m).
 */
export function buildLayerItems(
  editor: Pick<Editor, "getCurrentPageShapesSorted" | "getAssets">,
  t: TFunction,
): LayerItem[] {
  const shapes = editor.getCurrentPageShapesSorted();
  const assets = buildAssetMap(editor.getAssets());

  const children = new Map<string | undefined, TLShape[]>();
  const byId = new Map(shapes.map((shape) => [shape.id, shape]));
  for (const shape of shapes) {
    const parent = byId.has(shape.parentId as TLShape["id"]) ? shape.parentId : undefined;
    const siblings = children.get(parent) ?? [];
    siblings.push(shape);
    children.set(parent, siblings);
  }
  const items: LayerItem[] = [];
  function visit(parent: string | undefined, depth: number, hidden: boolean, locked: boolean) {
    for (const shape of [...(children.get(parent) ?? [])].reverse()) {
      const type = getLayerType(shape);
      items.push({
        id: shape.id,
        parentId: shape.parentId,
        depth,
        ancestorHidden: hidden,
        ancestorLocked: locked,
        type,
        name: getLayerDisplayName(shape, type, t),
        thumbnailUrl: getLayerThumbnailUrl(shape, type, assets),
        isHidden: shape.opacity === 0,
        isLocked: shape.isLocked === true,
      });
      visit(shape.id, depth + 1, hidden || shape.opacity === 0, locked || shape.isLocked);
    }
  }
  visit(undefined, 0, false, false);
  return items;
}
