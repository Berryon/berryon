/**
 * Burn-in subtitle layout for the film export: pure (text measurement is injected) so wrapping is
 * testable without a canvas.
 *
 * Rules: the text block may use ~80% of the frame width; one line when it fits, otherwise at most
 * two lines broken at the most balanced allowed position (spaces for Latin, between any two CJK
 * characters, honouring line-start/line-end punctuation rules). A narration that cannot fit two lines
 * shrinks the font down to a floor and finally ends the second line with an ellipsis.
 */

export const NODE_FLOW_SUBTITLE_WIDTH_SHARE = 0.8;
export const NODE_FLOW_SUBTITLE_MAX_LINES = 2;
const MIN_FONT_SCALE = 0.72;
const FONT_SCALE_STEP = 0.07;
const ELLIPSIS = "…";

/** Measure the rendered width of `text` at `fontSize` (px). */
export type NodeFlowSubtitleMeasure = (text: string, fontSize: number) => number;

export interface NodeFlowSubtitleLayout {
  fontSize: number;
  lines: string[];
}

const CJK_RE =
  /[\u1100-\u11FF\u2E80-\u303F\u3040-\u30FF\u3100-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]/;
// Punctuation that must not start a line / must not end a line.
const NO_LINE_START = new Set("，。！？、；：）」』】》〉”’…—·,.!?;:)]}%".split(""));
const NO_LINE_END = new Set("（「『【《〈“‘([{".split(""));

let graphemeSegmenter: Intl.Segmenter | null | undefined;

/**
 * Splits text into user-perceived characters so wrapping and ellipsizing never cut a ZWJ emoji,
 * flag, skin-tone modifier or variation selector in half. Falls back to code points when
 * `Intl.Segmenter` is unavailable.
 */
export function splitGraphemes(text: string): string[] {
  if (graphemeSegmenter === undefined) {
    graphemeSegmenter =
      typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
        ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
        : null;
  }
  return segmentText(text, graphemeSegmenter);
}

/** `segmenter` null means "unavailable": split by code point. Exported for the fallback test. */
export function segmentText(text: string, segmenter: Intl.Segmenter | null): string[] {
  if (!segmenter) return [...text];
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

function isCjk(char: string): boolean {
  return CJK_RE.test(char);
}

/** Indexes (into `chars`, one grapheme each) where the text may be split: chars[0..i) | chars[i..). */
function breakCandidates(chars: string[]): number[] {
  const candidates: number[] = [];
  for (let i = 1; i < chars.length; i += 1) {
    const prev = chars[i - 1] as string;
    const next = chars[i] as string;
    if (next === " ") {
      candidates.push(i);
      continue;
    }
    if (prev === " ") continue;
    if (!isCjk(prev) && !isCjk(next)) continue;
    if (NO_LINE_START.has(next) || NO_LINE_END.has(prev)) continue;
    candidates.push(i);
  }
  return candidates;
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function ellipsize(
  text: string,
  maxWidth: number,
  fontSize: number,
  measure: NodeFlowSubtitleMeasure,
): string {
  const chars = splitGraphemes(text);
  while (
    chars.length > 1 &&
    measure(`${chars.join("").trimEnd()}${ELLIPSIS}`, fontSize) > maxWidth
  ) {
    chars.pop();
  }
  return `${chars.join("").trimEnd()}${ELLIPSIS}`;
}

/** Split into at most two balanced lines at this exact font size; `fits` is false when it overflows. */
function wrapAtSize(
  text: string,
  maxWidth: number,
  fontSize: number,
  measure: NodeFlowSubtitleMeasure,
): { lines: string[]; fits: boolean } {
  if (measure(text, fontSize) <= maxWidth) return { lines: [text], fits: true };
  const chars = splitGraphemes(text);
  const candidates = breakCandidates(chars);
  let best: { lines: string[]; widest: number } | null = null;
  for (const index of candidates) {
    const left = chars.slice(0, index).join("").trim();
    const right = chars.slice(index).join("").trim();
    if (!left || !right) continue;
    const widest = Math.max(measure(left, fontSize), measure(right, fontSize));
    if (!best || widest < best.widest) best = { lines: [left, right], widest };
  }
  if (best && best.widest <= maxWidth) return { lines: best.lines, fits: true };
  if (best) return { lines: best.lines, fits: false };
  // No break opportunity (one long unbroken token): split at the character nearest the middle.
  const middle = Math.ceil(chars.length / 2);
  const lines = [chars.slice(0, middle).join("").trim(), chars.slice(middle).join("").trim()];
  const widest = Math.max(...lines.map((line) => measure(line, fontSize)));
  return { lines: lines.filter(Boolean), fits: widest <= maxWidth };
}

/**
 * Lay narration out for a frame: tries the base font size, then shrinks (down to 72%) until the text
 * fits in two lines, and as a last resort ellipsizes the second line.
 */
export function layoutNodeFlowSubtitle(
  rawText: string,
  frameWidth: number,
  baseFontSize: number,
  measure: NodeFlowSubtitleMeasure,
): NodeFlowSubtitleLayout {
  const text = normalizeText(rawText);
  if (!text) return { fontSize: baseFontSize, lines: [] };
  const maxWidth = Math.max(1, frameWidth * NODE_FLOW_SUBTITLE_WIDTH_SHARE);
  let fontSize = baseFontSize;
  for (let scale = 1; scale >= MIN_FONT_SCALE - 1e-9; scale -= FONT_SCALE_STEP) {
    fontSize = Math.max(1, Math.round(baseFontSize * scale));
    const wrapped = wrapAtSize(text, maxWidth, fontSize, measure);
    if (wrapped.fits) return { fontSize, lines: wrapped.lines };
  }
  return { fontSize, lines: truncateToTwoLines(text, maxWidth, fontSize, measure) };
}

/** Last resort: fill line one greedily, then ellipsize the remainder onto line two. */
function truncateToTwoLines(
  text: string,
  maxWidth: number,
  fontSize: number,
  measure: NodeFlowSubtitleMeasure,
): string[] {
  const chars = splitGraphemes(text);
  const candidates = breakCandidates(chars);
  let split = -1;
  for (const index of candidates) {
    if (measure(chars.slice(0, index).join("").trim(), fontSize) <= maxWidth) split = index;
    else break;
  }
  if (split === -1) {
    split = 1;
    while (
      split < chars.length - 1 &&
      measure(chars.slice(0, split + 1).join(""), fontSize) <= maxWidth
    )
      split += 1;
  }
  const first = chars.slice(0, split).join("").trim();
  const rest = chars.slice(split).join("").trim();
  if (!rest) return [first];
  return [
    first,
    measure(rest, fontSize) > maxWidth ? ellipsize(rest, maxWidth, fontSize, measure) : rest,
  ];
}
