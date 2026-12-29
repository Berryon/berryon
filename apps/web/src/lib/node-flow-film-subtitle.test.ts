import assert from "node:assert/strict";
import test from "node:test";
import { layoutNodeFlowSubtitle, segmentText, splitGraphemes } from "./node-flow-film-subtitle";

/** Deterministic metrics: CJK/fullwidth glyphs are 1em, Latin ~0.55em, spaces 0.3em. */
const measure = (text: string, fontSize: number) => {
  let width = 0;
  for (const char of text) {
    if (char === " ") width += 0.3 * fontSize;
    else if (/[⺀-鿿＀-￯]/.test(char)) width += fontSize;
    else width += 0.55 * fontSize;
  }
  return width;
};

const FRAME = 1920;
const FONT = 50; // 1080p base size

test("a one-line Latin sentence that fits 80% of the frame is not wrapped", () => {
  // ~58 Latin chars ≈ 1600px: over the old 86%/fontSize character budget, within 80% of 1920.
  const text = "The rain stopped and the city slowly woke up that morning.";
  assert.ok(measure(text, FONT) <= FRAME * 0.8);
  assert.deepEqual(layoutNodeFlowSubtitle(text, FRAME, FONT, measure), {
    fontSize: FONT,
    lines: [text],
  });
});

test("a one-line CJK sentence up to ~80% of the frame stays on one line", () => {
  const text = "雨停了，城市在清晨慢慢醒来，街灯一盏一盏熄灭了。";
  assert.ok(measure(text, FONT) <= FRAME * 0.8);
  assert.equal(layoutNodeFlowSubtitle(text, FRAME, FONT, measure).lines.length, 1);
});

test("a long sentence wraps into two balanced lines, never more", () => {
  const text =
    "When the last light finally went out over the harbour, nobody on the pier said a word about it.";
  const layout = layoutNodeFlowSubtitle(text, FRAME, FONT, measure);
  assert.equal(layout.lines.length, 2);
  const [first, second] = layout.lines.map((line) => measure(line, layout.fontSize));
  assert.ok(Math.max(first as number, second as number) <= FRAME * 0.8);
  assert.ok(Math.abs((first as number) - (second as number)) < FRAME * 0.2);
  assert.equal(layout.lines.join(" "), text);
});

test("CJK wraps between characters without starting a line with closing punctuation", () => {
  const text =
    "他站在码头上，看着最后一艘渔船慢慢驶进雾里，海面重新安静下来，只剩下潮水拍打着岸边的声音。";
  const layout = layoutNodeFlowSubtitle(text, FRAME, FONT, measure);
  assert.equal(layout.lines.length, 2);
  assert.equal(layout.lines.join(""), text);
  assert.ok(!/^[，。！？、；：]/.test(layout.lines[1] as string));
});

test("CJK breaks after a pause, or else between words", () => {
  const lines = (text: string) => layoutNodeFlowSubtitle(text, 400, 40, measure).lines;
  assert.deepEqual(lines("一杯拿铁，轻轻推到你面前。"), ["一杯拿铁，", "轻轻推到你面前。"]);
  assert.deepEqual(lines("清晨，小店刚亮起灯。"), ["清晨，", "小店刚亮起灯。"]);
  assert.ok(!lines("牛奶缓缓落进热咖啡里").some((line) => /^缓(?!缓)|^啡|^奶/.test(line)));
});

test("text too long for two lines shrinks the font, then ellipsizes", () => {
  const long = "这是一段非常非常长的旁白文字，".repeat(12);
  const layout = layoutNodeFlowSubtitle(long, FRAME, FONT, measure);
  assert.ok(layout.fontSize < FONT);
  assert.ok(layout.lines.length <= 2);
  for (const line of layout.lines)
    assert.ok(measure(line, layout.fontSize) <= FRAME * 0.8 + 1, `line overflows: ${line}`);
  assert.ok(layout.lines.at(-1)?.endsWith("…"));
});

test("a single unbroken token splits instead of overflowing, and empty text yields no lines", () => {
  const token = "x".repeat(120);
  const layout = layoutNodeFlowSubtitle(token, 1280, 33, measure);
  assert.equal(layout.lines.length, 2);
  assert.deepEqual(layoutNodeFlowSubtitle("   ", 1280, 33, measure).lines, []);
});

test("narrow (portrait) frames wrap to the 80% width of that frame", () => {
  const text = "She kept walking until the road ran out.";
  const layout = layoutNodeFlowSubtitle(text, 1080, 50, measure);
  for (const line of layout.lines) assert.ok(measure(line, layout.fontSize) <= 1080 * 0.8 + 1);
});

/** Grapheme-aware metrics: CJK and emoji clusters are 1em, Latin ~0.55em, spaces 0.3em. */
const measureClusters = (text: string, fontSize: number) => {
  let width = 0;
  for (const cluster of splitGraphemes(text)) {
    if (cluster === " ") width += 0.3 * fontSize;
    else if (/[⺀-鿿＀-￯]|\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(cluster))
      width += fontSize;
    else width += 0.55 * fontSize;
  }
  return width;
};

/** Every produced cluster must be a whole cluster of the source: nothing was cut in half. */
function assertClustersIntact(source: string, lines: string[]) {
  const sourceClusters = new Set(splitGraphemes(source));
  for (const line of lines) {
    for (const cluster of splitGraphemes(line)) {
      assert.ok(
        cluster === "…" || sourceClusters.has(cluster),
        `cut cluster ${JSON.stringify(cluster)} in ${JSON.stringify(line)}`,
      );
    }
  }
}

const PORTRAIT_FRAME = 360;
const PORTRAIT_FONT = 40;
const FAMILY = "👨‍👩‍👧‍👦";
const FLAG = "🇯🇵";
const THUMB = "👍🏽";
const HEART = "❤️";

test("splitGraphemes keeps ZWJ sequences, flags, skin tones and variation selectors whole", () => {
  assert.deepEqual(splitGraphemes(`${FAMILY}${FLAG}${THUMB}${HEART}a`), [
    FAMILY,
    FLAG,
    THUMB,
    HEART,
    "a",
  ]);
  assert.deepEqual(splitGraphemes(""), []);
});

test("an unbroken run of ZWJ family emoji wraps between whole families", () => {
  const text = FAMILY.repeat(12);
  const layout = layoutNodeFlowSubtitle(text, PORTRAIT_FRAME, PORTRAIT_FONT, measureClusters);
  assert.ok(layout.lines.length >= 1 && layout.lines.length <= 2);
  assertClustersIntact(text, layout.lines);
  for (const line of layout.lines) assert.equal(splitGraphemes(line).length > 0, true);
});

test("flags are never split into lone regional indicators", () => {
  const text = FLAG.repeat(14);
  const layout = layoutNodeFlowSubtitle(text, PORTRAIT_FRAME, PORTRAIT_FONT, measureClusters);
  assertClustersIntact(text, layout.lines);
  for (const line of layout.lines) {
    assert.equal(
      splitGraphemes(line.replace("…", "")).every((c) => c === FLAG),
      true,
    );
  }
});

test("skin-tone and variation-selector emoji survive wrapping and ellipsis", () => {
  const text = `${THUMB}${HEART}`.repeat(40);
  const layout = layoutNodeFlowSubtitle(text, PORTRAIT_FRAME, PORTRAIT_FONT, measureClusters);
  assert.equal(layout.lines.length, 2);
  assert.ok(layout.lines[1]?.endsWith("…"), "overlong text ends with an ellipsis");
  assertClustersIntact(text, layout.lines);
});

test("mixed CJK, Latin and emoji wrap in a narrow portrait frame without cutting clusters", () => {
  const text = `今天天气真好 ${FAMILY} let's go to the park ${FLAG} 然后一起吃饭 ${THUMB} see you ${HEART} 晚上见`;
  const layout = layoutNodeFlowSubtitle(text, PORTRAIT_FRAME, PORTRAIT_FONT, measureClusters);
  assert.ok(layout.lines.length >= 1 && layout.lines.length <= 2);
  assertClustersIntact(text, layout.lines);
  const maxWidth = PORTRAIT_FRAME * 0.8;
  for (const line of layout.lines) {
    assert.ok(measureClusters(line, layout.fontSize) <= maxWidth + 1e-6, `line too wide: ${line}`);
  }
});

test("falls back to code points when Intl.Segmenter is unavailable", () => {
  assert.deepEqual(segmentText("a👍b", null), ["a", "👍", "b"]);
  assert.deepEqual(
    segmentText("a👍🏽b", new Intl.Segmenter(undefined, { granularity: "grapheme" })),
    ["a", "👍🏽", "b"],
  );
});
