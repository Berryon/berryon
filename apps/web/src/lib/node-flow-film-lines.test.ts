import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import type { AudioPeaks } from "./audio-peaks";
import { createNodeFlowNode } from "./node-flow";
import {
  alignFilmLines,
  filmClipPrompt,
  followPerformance,
  readFilmLines,
  replaceFilmLine,
  unfollowPerformance,
} from "./node-flow-film-lines";

const FIRST_HALF = [
  "One fixed camera.",
  '0-4s: the cat lifts one paw and asks: "没有一个人，觉得我瘦吗？"',
  "4-8s: silent. It walks to the curtain.",
  '8-15s: it comes back and says: "我一点都不胖的。医生也说，我是骨架大。黑粉不要带节奏了。"',
].join("\n");
const SECOND_HALF = [
  "0-4s: silent. He stands in the corner.",
  '4-10s: he reads: "沙师弟不要哭，我心疼你。" He makes a heart and says: "谢谢二师兄。"',
  '10-15s: stone-faced: "你们不要在我直播间，一直……一直……刷，大师兄，师父又被抓走了。"',
].join("\n");

const CAT =
  "00000000000000006@GPR[PMMYe[UH@>@FF99F_l`OISQPNRSLD<521000000000000000000000135FKND:HPTJ" +
  "FJc`WD:9:889ESdOSRPPOJCFGZRTXWTQI>731000000000000000000000000000000000000000000000000042" +
  "1000000000000000000000000000000000000005742>;7631111111110000000000000000000000000000000" +
  "0000000000000000000000000000000000000012332110000000000000000000000000000000000000000000" +
  "000000000000000000000011100004=NYTMEDHMOF:9PVIE@A<`hO;9:DH=867>[^TF=@A=A:453100000000232" +
  "100327>HQZTD<G`VFFIJSNUH76:Rae][[C;JTXD89EC7127::?C86HVQORG55TUQMH?332100000000000000000" +
  "018=9PNBKP@8;PPHDE:5D^a`[b\\>4OJILE645=KHMQ77C[db^\\PKILC54421000000000006";
const MONK =
  "0000000000000000000000000000000000000000000000000111242574433244434522223222232222112221" +
  "1111111110000011111113445321111100111110000000000000000000000111111111111111101001111111" +
  "000001111011000100111111101222125566?CA>B9>@<=>CA?D<63Ajj\\PHNKE67425?@BB?746?JQO:767>?9=" +
  ";HRPSBDFEC@BJ?==?=6222211110000000011011100000111111110000000000001224:OUC;;PRNPQQOC98:?" +
  ">967AKFEC?;5211100000000000000000000000000000000003<@CFJNEE:79ShlQR_Q=8QPPE>CQJ<877BC;<K" +
  "QH98?SQG@<632124:DHKD;859>KI@B?A;:8;??=:7>IRSC>8521110000000000000000JLH?::<><98@CA<8531" +
  "110000012469:9COF:9HVKSI=9CE?95BWMIR?6:G?87;ESM@722110000000000000000000";

const peaks = (curve: string): AudioPeaks => ({
  seconds: 15,
  values: Float32Array.from(curve, (char) => (char.charCodeAt(0) - 48) / 60),
});

test("reads the quoted words of each timed beat", () => {
  const lines = readFilmLines(SECOND_HALF);
  assert.deepEqual(
    lines.map((line) => line.text),
    [
      "沙师弟不要哭，我心疼你。",
      "谢谢二师兄。",
      "你们不要在我直播间，一直……一直……刷，大师兄，师父又被抓走了。",
    ],
  );
  assert.equal(lines[0]?.from, 4);
  assert.ok(lines[1]!.from > 7 && lines[1]!.from < 9);
  assert.equal(lines[2]?.from, 10);
  assert.deepEqual(readFilmLines('A sign says "OPEN". Slow push in.'), []);
});

test("replaces one line and keeps the rest of the prompt", () => {
  const next = replaceFilmLine(SECOND_HALF, 1, '谢谢"师父"。');
  assert.deepEqual(
    readFilmLines(next).map((line) => line.text),
    [
      "沙师弟不要哭，我心疼你。",
      "谢谢师父。",
      "你们不要在我直播间，一直……一直……刷，大师兄，师父又被抓走了。",
    ],
  );
  assert.equal(next.split("\n")[0], SECOND_HALF.split("\n")[0]);
  assert.equal(replaceFilmLine(SECOND_HALF, 1, "  "), SECOND_HALF);
});

test("captions land on the words of real clips", () => {
  const cases = [
    { prompt: FIRST_HALF, curve: CAT, spoken: [0.4, 1.5, 9.2, 10.7, 11.7, 12.8] },
    { prompt: SECOND_HALF, curve: MONK, spoken: [5, 6.2, 8.2, 9.8, 11, 11.5, 11.9, 12.4, 13.2] },
  ];
  for (const { prompt, curve, spoken } of cases) {
    const phrases = alignFilmLines(readFilmLines(prompt), peaks(curve));
    assert.equal(phrases.length, spoken.length);
    for (const [index, phrase] of phrases.entries()) {
      const late = Math.abs(phrase.start - spoken[index]!);
      assert.ok(late <= 0.6, `${phrase.text} is ${late.toFixed(2)} s off`);
      assert.ok(phrase.end > phrase.start);
      assert.ok(phrase.end <= (phrases[index + 1]?.start ?? 15) + 0.01);
    }
  }
});

test("shows a pause and hides the punchline until it is spoken", () => {
  const phrases = alignFilmLines(readFilmLines(SECOND_HALF), peaks(MONK));
  assert.deepEqual(
    phrases.slice(-6).map((phrase) => phrase.text),
    ["你们不要在我直播间", "一直……", "一直……", "刷", "大师兄", "师父又被抓走了"],
  );
});

test("English lines are not cut at every comma", () => {
  const line = '0-9s: "Don\'t cry, Grim. Please stop and just... just surviving."';
  assert.deepEqual(
    alignFilmLines(readFilmLines(line), undefined).map((phrase) => phrase.text),
    ["Don't cry, Grim", "Please stop and just...", "just surviving"],
  );
});

test("falls back to the planned times without usable sound", () => {
  const lines = readFilmLines(FIRST_HALF);
  const silent = { seconds: 15, values: new Float32Array(600) };
  for (const sound of [undefined, silent]) assert.equal(alignFilmLines(lines, sound)[2]?.start, 8);
});

test("reactions follow the performance when it runs early or late", () => {
  const phrases = [
    { text: "a", planned: 4, start: 6, end: 7 },
    { text: "b", planned: 10, start: 11, end: 12 },
  ];
  assert.equal(followPerformance(4, phrases, 15), 6);
  assert.equal(followPerformance(7, phrases, 15), 8.5);
  assert.equal(followPerformance(2, phrases, 15), 3);
  assert.equal(followPerformance(3, [], 15), 3);
});

test("captions come from the prompt that made the current clip", () => {
  const runId = "6f9619ff-8b86-4d01-b42d-00cf4fc964ff";
  const node = {
    ...createNodeFlowNode("video", { x: 0, y: 0 }, { id: "clip", prompt: "new words" }),
    origin: { runId, mediaId: "m" },
  };
  const run = {
    id: runId,
    nodeId: "clip",
    promptParts: [{ type: "text", text: "old words" }],
    request: { kind: "video", input: {} },
  } as never;
  const document = { ...createNodeFlowDocument(), nodes: [node], runs: [run] };
  assert.equal(filmClipPrompt(document, node, null), "old words");
  assert.equal(filmClipPrompt({ ...document, runs: [] }, node, null), "new words");
  const upload = { ...node, origin: null, media: { id: "m", url: "https://cdn.test/a.mp4" } };
  assert.equal(filmClipPrompt({ ...document, nodes: [upload], runs: [] }, upload, null), "");
});

test("a connected script counts as part of the clip's prompt", () => {
  const text = createNodeFlowNode("text", { x: 0, y: 0 }, { id: "script", text: FIRST_HALF });
  const clip = createNodeFlowNode("video", { x: 9, y: 0 }, { id: "clip", prompt: "Close-up." });
  const run = {
    id: "6f9619ff-8b86-4d01-b42d-00cf4fc964ff",
    nodeId: "clip",
    promptParts: [{ type: "text", text: "Close-up." }],
    request: { kind: "video", input: {} },
  } as never;
  const document = {
    ...createNodeFlowDocument(),
    nodes: [text, clip],
    edges: [{ id: "e", source: "script", target: "clip" }],
    runs: [run],
  };
  assert.equal(readFilmLines(filmClipPrompt(document, clip, run)).length, 2);
});

test("a blank quote is not a line and does not shift the others", () => {
  const prompt = "0-4s: “ ” then “Hello”";
  assert.equal(readFilmLines(prompt)[0]?.text, "Hello");
  assert.equal(replaceFilmLine(prompt, 0, "New"), '0-4s: “ ” then "New"');
});

test("every phrase of a crowded beat gets its own moment", () => {
  const phrases = alignFilmLines(readFilmLines('0-0.4s: "A. B. C. D."'), undefined);
  assert.equal(phrases.length, 4);
  for (const [index, phrase] of phrases.entries()) assert.ok(phrase.end > phrase.start, `${index}`);
  assert.ok(phrases[0]!.end <= phrases[1]!.start + 0.05);
});

test("clip time and script time convert back and forth", () => {
  const phrases = [
    { text: "a", planned: 4, start: 6, end: 7 },
    { text: "b", planned: 10, start: 11, end: 12 },
  ];
  for (const at of [0, 2, 4, 7, 10, 13])
    assert.ok(
      Math.abs(unfollowPerformance(followPerformance(at, phrases, 15), phrases, 15) - at) < 1e-9,
    );
});

test("a translation is shown sentence by sentence, or whole when the sentences do not match", () => {
  const lines = readFilmLines('0-8s: "我不怕的。荆轲也说，我跑得最快。"');
  const shown = (translation?: string) =>
    alignFilmLines(lines, undefined, translation === undefined ? undefined : [translation]).map(
      (phrase) => phrase.translation,
    );
  assert.deepEqual(shown("I was not scared. Even he says I am the fastest."), [
    "I was not scared.",
    "Even he says I am the fastest.",
    "Even he says I am the fastest.",
  ]);
  assert.deepEqual(shown("Not scared, and fast"), new Array(3).fill("Not scared, and fast"));
  assert.deepEqual(shown(), [undefined, undefined, undefined]);
  const stuck = readFilmLines('0-8s: "你们不要一直……一直喊。"');
  const whole = "Please stop just... just yelling.";
  assert.deepEqual(
    alignFilmLines(stuck, undefined, [whole]).map(({ translation }) => translation),
    [whole, whole],
  );
});
