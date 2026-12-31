import {
  getNodeFlowReferences,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
} from "@repo/shared";
import type { AudioPeaks } from "./audio-peaks";

export interface FilmLine {
  text: string;
  from: number;
  to: number;
}

export interface FilmPhrase {
  text: string;
  translation?: string;
  planned: number;
  start: number;
  end: number;
}

const BEAT = /^\s*(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*s\b/;
const QUOTED = /"([^"\n]+)"|“([^”\n]+)”/g;
const PHRASE = /[^，。？！；、.?!;…]+[，。？！；、.?!;…]*/g;
const SENTENCE = /[^.?!…]+[.?!…]*["”'’]*/g;
const SENTENCE_END = /[。？！?!]|[^.]\.$/;
const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const WORD = /[\p{Script=Latin}\p{Script=Cyrillic}\p{N}'’]+/gu;
const STEPS_PER_SECOND = 10;
const READ_AHEAD_SECONDS = 0.15;
const LINGER_SECONDS = 0.35;

function speechSeconds(text: string): number {
  const wide = [...text].filter((char) => WIDE.test(char)).length;
  const words = text.match(WORD)?.length ?? 0;
  return 0.12 + wide * 0.17 + words * 0.28;
}

export function readFilmLines(prompt: string): FilmLine[] {
  const lines: FilmLine[] = [];
  for (const row of prompt.split("\n")) {
    const beat = BEAT.exec(row);
    if (!beat) continue;
    const from = Number(beat[1]);
    const length = Number(beat[2]) - from;
    if (!(length > 0)) continue;
    const quotes = [...row.matchAll(QUOTED)].map((match) => (match[1] ?? match[2] ?? "").trim());
    const spoken = quotes.map(speechSeconds);
    const total = spoken.reduce((sum, seconds) => sum + seconds, 0);
    let done = 0;
    for (const [index, text] of quotes.entries()) {
      const start = from + (length * done) / total;
      done += spoken[index]!;
      if (text) lines.push({ text, from: start, to: from + (length * done) / total });
    }
  }
  return lines;
}

export function replaceFilmLine(prompt: string, index: number, text: string): string {
  const clean = text.replace(/["“”\n]/g, "").trim();
  if (!clean) return prompt;
  let seen = -1;
  return prompt
    .split("\n")
    .map((row) =>
      BEAT.test(row)
        ? row.replace(QUOTED, (quote) => {
            if (!quote.slice(1, -1).trim()) return quote;
            seen += 1;
            return seen === index ? `"${clean}"` : quote;
          })
        : row,
    )
    .join("\n");
}

function withConnectedText(document: NodeFlowDocument, node: NodeFlowNode, prompt: string) {
  const connected = getNodeFlowReferences(document, node.id).flatMap(({ type, text }) =>
    type === "text" && text ? [text] : [],
  );
  return [...connected, prompt].join("\n");
}

export function filmDraftPrompt(document: NodeFlowDocument, node: NodeFlowNode): string {
  return withConnectedText(document, node, node.draft.prompt);
}

export function filmClipPrompt(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  latest: NodeFlowRunRecord | null,
): string {
  const run = document.runs.find((item) => item.id === node.origin?.runId) ?? latest;
  if (!run) return node.media ? "" : filmDraftPrompt(document, node);
  const input = "input" in run.request ? run.request.input : null;
  if (input && "prompt" in input && typeof input.prompt === "string") return input.prompt;
  const own = (run.promptParts ?? []).map((part) => (part.type === "text" ? part.text : ""));
  return withConnectedText(document, node, own.join(""));
}

function translatePhrases(phrases: readonly string[], translation = ""): string[] {
  const whole = translation.trim();
  const sentences = whole.match(SENTENCE)?.map((part) => part.trim()) ?? [];
  let sentence = 0;
  const places = phrases.map((phrase) => {
    const place = sentence;
    if (SENTENCE_END.test(phrase)) sentence += 1;
    return place;
  });
  const count = (places.at(-1) ?? -1) + 1;
  return places.map((place) => (sentences.length === count ? sentences[place]! : whole));
}

function splitPhrases(lines: readonly FilmLine[], translations: readonly string[]) {
  return lines.flatMap(({ text, from, to }, line) => {
    const parts = text.match(PHRASE) ?? [];
    const translated = translatePhrases(parts, translations[line]);
    const spoken = parts.map(speechSeconds);
    const total = spoken.reduce((sum, seconds) => sum + seconds, 0) || 1;
    let done = 0;
    return parts.map((part, index) => {
      const planned = from + ((to - from) * 0.8 * done) / total;
      done += spoken[index]!;
      const pause = /[…]|\.{3}/.test(part);
      const label = part.replace(/[，。；、,.;…\s]+$/u, "").trim();
      const dots = WIDE.test(label) ? "……" : "...";
      return {
        text: pause ? label + dots : label,
        translation: translated[index],
        planned,
        seconds: spoken[index]!,
      };
    });
  });
}

function levelsPerStep({ values, seconds }: AudioPeaks): number[] {
  const steps = Math.max(1, Math.floor(seconds * STEPS_PER_SECOND));
  return Array.from({ length: steps }, (_, step) => {
    const from = Math.floor((step * values.length) / steps);
    const to = Math.max(from + 1, Math.floor(((step + 1) * values.length) / steps));
    let sum = 0;
    for (let i = from; i < to; i++) sum += (values[i] ?? 0) ** 2;
    return Math.sqrt(sum / (to - from));
  });
}

export function alignFilmLines(
  lines: readonly FilmLine[],
  peaks: AudioPeaks | undefined,
  translations: readonly string[] = [],
): FilmPhrase[] {
  const phrases = splitPhrases(lines, translations);
  if (!phrases.length) return [];
  const starts = (peaks && placePhrases(phrases, levelsPerStep(peaks))) ?? null;
  return phrases.map(({ text, translation, planned, seconds }, index) => {
    const placed = starts?.[index];
    const start = placed ? Math.max(0, placed.start - READ_AHEAD_SECONDS) : planned;
    const next = starts?.[index + 1]?.start ?? phrases[index + 1]?.planned ?? Infinity;
    const end = (placed ? placed.end : planned + seconds) + LINGER_SECONDS;
    return {
      text,
      ...(translation && { translation }),
      planned,
      start,
      end: Math.max(start + 0.05, Math.min(end, next - 0.15)),
    };
  });
}

function placePhrases(
  phrases: readonly { planned: number; seconds: number }[],
  levels: readonly number[],
): { start: number; end: number }[] | null {
  const steps = levels.length;
  const sorted = [...levels].sort((a, b) => a - b);
  const quiet = sorted[Math.floor(steps / 10)] ?? 0;
  const loud = sorted[Math.floor(steps * 0.95)] ?? 0;
  if (loud <= 0) return null;
  const threshold = Math.max(quiet * 3, loud * 0.12);
  const voiced = levels.map((level) => (level > threshold ? 1 : 0));
  const heard = [0];
  for (const value of voiced) heard.push(heard[heard.length - 1]! + value);

  let best = heard.map((count) => count * 0.35);
  const trail: { from: Int16Array; end: Int16Array }[] = [];
  for (const { planned, seconds } of phrases) {
    const cost = new Array<number>(steps + 1).fill(Number.POSITIVE_INFINITY);
    const from = new Int16Array(steps + 1).fill(-1);
    const longest = Math.floor(seconds * STEPS_PER_SECOND * 2.6) + 3;
    for (let start = 0; start < steps; start++) {
      const before = best[start]!;
      if (!Number.isFinite(before)) continue;
      const late = Math.min(3, Math.abs(start / STEPS_PER_SECOND - planned) * 0.35);
      const edge = (voiced[start] ? 0 : 1) + (start > 0 && voiced[start - 1] ? 0.5 : 0);
      for (let end = start + 2; end <= Math.min(steps, start + longest); end++) {
        const length = (end - start) / STEPS_PER_SECOND;
        const silent = end - start - (heard[end]! - heard[start]!);
        const total =
          before + ((length - seconds) / seconds) ** 2 * 2.2 + silent * 0.8 + late + edge;
        if (total < cost[end]!) {
          cost[end] = total;
          from[end] = start;
        }
      }
    }
    const after = new Array<number>(steps + 1).fill(Number.POSITIVE_INFINITY);
    const end = new Int16Array(steps + 1).fill(-1);
    for (let step = 0; step <= steps; step++) {
      const waiting = step > 0 ? after[step - 1]! + voiced[step - 1]! * 0.35 : Infinity;
      after[step] = Math.min(waiting, cost[step]!);
      end[step] = waiting < cost[step]! ? end[step - 1]! : step;
    }
    trail.push({ from, end });
    best = after;
  }
  if (!Number.isFinite(best[steps]!)) return null;
  const placed: { start: number; end: number }[] = [];
  let step = steps;
  for (const { from, end } of trail.reverse()) {
    const last = end[step]!;
    const first = from[last]!;
    placed.unshift({ start: first / STEPS_PER_SECOND, end: last / STEPS_PER_SECOND });
    step = first;
  }
  return placed;
}

export function followPerformance(at: number, phrases: readonly FilmPhrase[], length: number) {
  return convert(at, phrases, length, "planned", "start");
}

export function unfollowPerformance(at: number, phrases: readonly FilmPhrase[], length: number) {
  return convert(at, phrases, length, "start", "planned");
}

function convert(
  at: number,
  phrases: readonly FilmPhrase[],
  length: number,
  from: "planned" | "start",
  to: "planned" | "start",
) {
  let left = { planned: 0, start: 0 };
  for (const right of [...phrases, { planned: length, start: length }]) {
    if (right.planned <= left.planned || right.start <= left.start) continue;
    if (at <= right[from]) {
      const share = (at - left[from]) / (right[from] - left[from]);
      return left[to] + share * (right[to] - left[to]);
    }
    left = right;
  }
  return at;
}
