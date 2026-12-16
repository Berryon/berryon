import {
  type FlowShowcaseCopy,
  type FlowShowcaseSummary,
  MAX_FLOW_SHOWCASE_LEARN_POINTS,
  type NodeFlowDocument,
  type NodeFlowMedia,
  type PublishFlowShowcaseInput,
} from "@repo/shared";
import { PROJECT_NAME_MAX_LENGTH } from "./project-action-state";

type NodeFlowNode = NodeFlowDocument["nodes"][number];
type NodeTypeCounts = FlowShowcaseSummary["nodeTypeCounts"];
export type FlowShowcaseNodeType = keyof NodeTypeCounts;

/** Order of the "how it is built" line: the film's heaviest media types first. */
const NODE_COUNT_ORDER: readonly FlowShowcaseNodeType[] = [
  "video",
  "image",
  "text",
  "audio",
  "playlist",
];

/** Ratios the publish form offers when the film does not report its dimensions. */
export const FLOW_SHOWCASE_ASPECT_RATIOS = [
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
  "21:9",
  "3:2",
  "2:3",
] as const;

const FALLBACK_ASPECT_RATIO = "16:9";
const ASPECT_RATIO_TOLERANCE = 0.03;
const MAX_RUNTIME_SECONDS = 3600;

export const FLOW_SHOWCASE_LIMITS = {
  title: 80,
  logline: 240,
  style: 60,
  learnPoint: 140,
} as const;

/** `m:ss`, e.g. 125 → "2:05". Hours are folded into minutes (the runtime cap is 60:00). */
export function formatShowcaseRuntime(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0;
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, "0")}`;
}

export interface ShowcaseNodeCountPart {
  type: FlowShowcaseNodeType;
  count: number;
}

/** Non-zero node counts in display order. */
export function getShowcaseNodeCountParts(counts: NodeTypeCounts): ShowcaseNodeCountPart[] {
  return NODE_COUNT_ORDER.flatMap((type) =>
    counts[type] > 0 ? [{ type, count: counts[type] }] : [],
  );
}

/** "24 video · 28 image · 6 text"; `label` supplies the localized "{count} {type}" text. */
export function formatShowcaseNodeCountLine(
  counts: NodeTypeCounts,
  label: (part: ShowcaseNodeCountPart) => string,
): string {
  return getShowcaseNodeCountParts(counts).map(label).join(" · ");
}

export type NodeFlowMediaNode = NodeFlowNode & { media: NodeFlowMedia };

function mediaNodes(document: NodeFlowDocument, type: "video" | "image"): NodeFlowMediaNode[] {
  return document.nodes.filter(
    (node): node is NodeFlowMediaNode => node.type === type && node.media !== null,
  );
}

/** Video nodes that hold a result, in document order. */
export function listPublishableVideos(document: NodeFlowDocument): NodeFlowMediaNode[] {
  return mediaNodes(document, "video");
}

/** Image nodes that hold a result, in document order. */
export function listPublishableImages(document: NodeFlowDocument): NodeFlowMediaNode[] {
  return mediaNodes(document, "image");
}

/** The longest video wins (the finished film); ties and unknown durations keep document order. */
export function pickDefaultFilmNode(
  videos: readonly NodeFlowMediaNode[],
): NodeFlowMediaNode | null {
  let best: NodeFlowMediaNode | null = null;
  for (const node of videos) {
    if (!best || (node.media.duration ?? 0) > (best.media.duration ?? 0)) best = node;
  }
  return best;
}

function ratioValue(ratio: string): number | null {
  const [width, height] = ratio.split(":").map(Number);
  return width && height ? width / height : null;
}

/**
 * Prefer the image whose shape matches the film so the card crop stays faithful; fall back to the
 * first image. Images without dimensions only win when nothing measurable exists.
 */
export function pickDefaultCoverNode(
  images: readonly NodeFlowMediaNode[],
  aspectRatio?: string | null,
): NodeFlowMediaNode | null {
  const target = aspectRatio ? ratioValue(aspectRatio) : null;
  if (target) {
    let best: NodeFlowMediaNode | null = null;
    let bestDelta = Number.POSITIVE_INFINITY;
    for (const node of images) {
      const { width, height } = node.media;
      if (!width || !height) continue;
      const delta = Math.abs(width / height - target) / target;
      if (delta < bestDelta) {
        best = node;
        bestDelta = delta;
      }
    }
    if (best && bestDelta <= ASPECT_RATIO_TOLERANCE) return best;
  }
  return images[0] ?? null;
}

/**
 * Snap measured dimensions to a standard ratio ("16:9"). Returns `null` when the size is unknown
 * or not close to any standard ratio, so the form can ask instead of guessing.
 */
export function deriveShowcaseAspectRatio(
  width: number | null | undefined,
  height: number | null | undefined,
): string | null {
  if (!width || !height || width <= 0 || height <= 0) return null;
  const actual = width / height;
  let best: string | null = null;
  let bestDelta = Number.POSITIVE_INFINITY;
  for (const ratio of FLOW_SHOWCASE_ASPECT_RATIOS) {
    const value = ratioValue(ratio);
    if (!value) continue;
    const delta = Math.abs(actual - value) / value;
    if (delta < bestDelta) {
      best = ratio;
      bestDelta = delta;
    }
  }
  return bestDelta <= ASPECT_RATIO_TOLERANCE ? best : null;
}

/** Width / height of a stored ratio; malformed values fall back to 16:9. */
export function showcaseAspectRatioValue(ratio: string): number {
  return ratioValue(ratio) ?? 16 / 9;
}

/** CSS `aspect-ratio` value for a stored ratio, e.g. "9:16" → "9 / 16". */
export function showcaseAspectRatioToCss(ratio: string): string {
  return (ratioValue(ratio) ? ratio : FALLBACK_ASPECT_RATIO).replace(":", " / ");
}

/** Whole seconds clamped to the contract's 1…3600 range, or `null` without a usable duration. */
export function runtimeSecondsFromDuration(duration: number | null | undefined): number | null {
  if (duration === null || duration === undefined || !Number.isFinite(duration) || duration <= 0)
    return null;
  return Math.min(MAX_RUNTIME_SECONDS, Math.max(1, Math.round(duration)));
}

export interface ShowcaseCopyDraft {
  title: string;
  logline: string;
  style: string;
  /** One learn point per line. */
  learnPoints: string;
}

export const EMPTY_SHOWCASE_COPY_DRAFT: ShowcaseCopyDraft = {
  title: "",
  logline: "",
  style: "",
  learnPoints: "",
};

export function parseShowcaseLearnPoints(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export type ShowcaseCopyError =
  | "titleRequired"
  | "loglineRequired"
  | "styleRequired"
  | "titleTooLong"
  | "loglineTooLong"
  | "styleTooLong"
  | "tooManyPoints"
  | "pointTooLong";

function isBlankCopyDraft(draft: ShowcaseCopyDraft): boolean {
  return [draft.title, draft.logline, draft.style, draft.learnPoints].every((v) => !v.trim());
}

/** Validate one locale block against the contract's limits; returns the first problem. */
export function validateShowcaseCopyDraft(
  draft: ShowcaseCopyDraft,
): { ok: true; copy: FlowShowcaseCopy } | { ok: false; error: ShowcaseCopyError } {
  const title = draft.title.trim();
  const logline = draft.logline.trim();
  const style = draft.style.trim();
  const learnPoints = parseShowcaseLearnPoints(draft.learnPoints);
  if (!title) return { ok: false, error: "titleRequired" };
  if (!logline) return { ok: false, error: "loglineRequired" };
  if (!style) return { ok: false, error: "styleRequired" };
  if (title.length > FLOW_SHOWCASE_LIMITS.title) return { ok: false, error: "titleTooLong" };
  if (logline.length > FLOW_SHOWCASE_LIMITS.logline) return { ok: false, error: "loglineTooLong" };
  if (style.length > FLOW_SHOWCASE_LIMITS.style) return { ok: false, error: "styleTooLong" };
  if (learnPoints.length > MAX_FLOW_SHOWCASE_LEARN_POINTS)
    return { ok: false, error: "tooManyPoints" };
  if (learnPoints.some((point) => point.length > FLOW_SHOWCASE_LIMITS.learnPoint))
    return { ok: false, error: "pointTooLong" };
  return { ok: true, copy: { title, logline, style, learnPoints } };
}

export interface ShowcasePublishDraft {
  projectId: string;
  en: ShowcaseCopyDraft;
  zh: ShowcaseCopyDraft;
  filmNode: NodeFlowMediaNode | null;
  coverNode: NodeFlowMediaNode | null;
  /** Free text from the runtime field (seconds). */
  runtime: string;
  aspectRatio: string;
}

export type ShowcasePublishError =
  | ShowcaseCopyError
  | "filmRequired"
  | "coverRequired"
  | "runtimeInvalid"
  | "aspectRatioRequired";

export type ShowcaseCopyField = "title" | "logline" | "style" | "learnPoints";
export type ShowcaseFormField =
  | `${"en" | "zh"}.${ShowcaseCopyField}`
  | "film"
  | "cover"
  | "runtime"
  | "aspectRatio";

export interface ShowcaseFormError {
  field: ShowcaseFormField;
  error: ShowcasePublishError;
}

function collectCopyErrors(draft: ShowcaseCopyDraft, locale: "en" | "zh"): ShowcaseFormError[] {
  const errors: ShowcaseFormError[] = [];
  const add = (field: ShowcaseCopyField, error: ShowcaseCopyError) =>
    errors.push({ field: `${locale}.${field}`, error });
  const title = draft.title.trim();
  const logline = draft.logline.trim();
  const style = draft.style.trim();
  const points = parseShowcaseLearnPoints(draft.learnPoints);
  if (!title) add("title", "titleRequired");
  else if (title.length > FLOW_SHOWCASE_LIMITS.title) add("title", "titleTooLong");
  if (!logline) add("logline", "loglineRequired");
  else if (logline.length > FLOW_SHOWCASE_LIMITS.logline) add("logline", "loglineTooLong");
  if (!style) add("style", "styleRequired");
  else if (style.length > FLOW_SHOWCASE_LIMITS.style) add("style", "styleTooLong");
  if (points.length > MAX_FLOW_SHOWCASE_LEARN_POINTS) add("learnPoints", "tooManyPoints");
  else if (points.some((point) => point.length > FLOW_SHOWCASE_LIMITS.learnPoint))
    add("learnPoints", "pointTooLong");
  return errors;
}

/**
 * Every problem in the publish form, in on-screen order, each tied to the field it belongs to so
 * the form can show it beside that field. The zh-CN block is only checked once any of it is filled.
 */
export function collectShowcasePublishErrors(draft: ShowcasePublishDraft): ShowcaseFormError[] {
  const errors = collectCopyErrors(draft.en, "en");
  if (!isBlankCopyDraft(draft.zh)) errors.push(...collectCopyErrors(draft.zh, "zh"));
  if (!draft.filmNode) errors.push({ field: "film", error: "filmRequired" });
  if (!draft.coverNode) errors.push({ field: "cover", error: "coverRequired" });
  const runtime = Number(draft.runtime.trim());
  if (!Number.isInteger(runtime) || runtime < 1 || runtime > MAX_RUNTIME_SECONDS)
    errors.push({ field: "runtime", error: "runtimeInvalid" });
  const aspectRatio = draft.aspectRatio.trim();
  if (aspectRatio.length < 3 || aspectRatio.length > 8)
    errors.push({ field: "aspectRatio", error: "aspectRatioRequired" });
  return errors;
}

/** The limit a length error refers to, for the `{{count}}` in its message. */
export function getShowcasePublishErrorLimit(error: ShowcasePublishError): number | null {
  switch (error) {
    case "titleTooLong":
      return FLOW_SHOWCASE_LIMITS.title;
    case "loglineTooLong":
      return FLOW_SHOWCASE_LIMITS.logline;
    case "styleTooLong":
      return FLOW_SHOWCASE_LIMITS.style;
    case "tooManyPoints":
      return MAX_FLOW_SHOWCASE_LEARN_POINTS;
    case "pointTooLong":
      return FLOW_SHOWCASE_LIMITS.learnPoint;
    default:
      return null;
  }
}

export type ShowcasePublishResult =
  | { ok: true; input: PublishFlowShowcaseInput }
  | { ok: false; error: ShowcasePublishError; locale?: "en" | "zh-CN" };

/**
 * Build the `/publish` payload. Visibility is always "admin": publishing never exposes a film to
 * every user, that is a separate, confirmed step on the gallery. The zh-CN block is optional but
 * must be complete when any of it is filled in.
 */
export function buildShowcasePublishInput(draft: ShowcasePublishDraft): ShowcasePublishResult {
  const en = validateShowcaseCopyDraft(draft.en);
  if (!en.ok) return { ok: false, error: en.error, locale: "en" };
  let zh: FlowShowcaseCopy | undefined;
  if (!isBlankCopyDraft(draft.zh)) {
    const result = validateShowcaseCopyDraft(draft.zh);
    if (!result.ok) return { ok: false, error: result.error, locale: "zh-CN" };
    zh = result.copy;
  }
  if (!draft.filmNode) return { ok: false, error: "filmRequired" };
  if (!draft.coverNode) return { ok: false, error: "coverRequired" };
  const runtime = Number(draft.runtime.trim());
  if (!Number.isInteger(runtime) || runtime < 1 || runtime > MAX_RUNTIME_SECONDS)
    return { ok: false, error: "runtimeInvalid" };
  const aspectRatio = draft.aspectRatio.trim();
  if (aspectRatio.length < 3 || aspectRatio.length > 8)
    return { ok: false, error: "aspectRatioRequired" };
  return {
    ok: true,
    input: {
      projectId: draft.projectId,
      copy: zh ? { en: en.copy, "zh-CN": zh } : { en: en.copy },
      filmUrl: draft.filmNode.media.url,
      coverUrl: draft.coverNode.media.url,
      runtimeSeconds: runtime,
      aspectRatio,
      visibility: "admin",
    },
  };
}

/**
 * Name for a project made with "Use this template": the localized title with a copy mark, e.g.
 * "A Cloud Looking for Work (copy)". `format` wraps a title in the localized pattern; the title is
 * shortened so the mark always survives the API's name limit.
 */
export function showcaseCopyName(title: string, format: (title: string) => string): string {
  const trimmed = title.trim();
  const overhead = format("").length;
  const room = Math.max(1, PROJECT_NAME_MAX_LENGTH - overhead);
  if (trimmed.length <= room) return format(trimmed);
  // The API measures UTF-16 length. Keep whole code points and leave room for the ellipsis.
  let fitted = "";
  for (const char of trimmed) {
    if (fitted.length + char.length >= room) break;
    fitted += char;
  }
  return format(`${fitted.trimEnd()}…`);
}
