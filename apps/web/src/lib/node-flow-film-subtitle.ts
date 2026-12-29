/**
 * Burn-in subtitles use injected measurement and about 80% of frame width. Try one line,
 * then the most balanced legal two-line split, honoring Latin word breaks and CJK punctuation.
 * Shrink to the font floor before using an ellipsis on the second line.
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
const CJK_PAUSE = new Set("，。！？、；：");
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

let wordSegmenter: Intl.Segmenter | null | undefined;

function wordBoundaries(chars: string[]): Set<number> {
  if (wordSegmenter === undefined)
    wordSegmenter =
      typeof Intl.Segmenter === "function"
        ? new Intl.Segmenter("zh", { granularity: "word" })
        : null;
  const starts = new Set(
    wordSegmenter ? Array.from(wordSegmenter.segment(chars.join("")), ({ index }) => index) : [],
  );
  const boundaries = new Set<number>();
  let offset = 0;
  for (const [index, char] of chars.entries()) {
    if (starts.has(offset)) boundaries.add(index);
    offset += char.length;
  }
  return boundaries;
}

function breakTiers(chars: string[]): number[][] {
  const candidates = breakCandidates(chars);
  const words = wordBoundaries(chars);
  return [
    candidates.filter((index) => CJK_PAUSE.has(chars[index - 1] as string)),
    candidates.filter((index) => words.has(index)),
    candidates,
  ];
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
  let best: { lines: string[]; widest: number } | null = null;
  for (const candidates of breakTiers(chars)) {
    best = null;
    for (const index of candidates) {
      const left = chars.slice(0, index).join("").trim();
      const right = chars.slice(index).join("").trim();
      if (!left || !right) continue;
      const widest = Math.max(measure(left, fontSize), measure(right, fontSize));
      if (!best || widest < best.widest) best = { lines: [left, right], widest };
    }
    if (best && best.widest <= maxWidth) return { lines: best.lines, fits: true };
  }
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
