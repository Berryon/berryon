import type { AgentVisibleTextBoundary } from "./agent-visible-text";
import { renderFinalText } from "./mastra-runtime-result";
import {
  CANVAS_SCHEMA_LABEL_TEST,
  containsInternalCanvasMetadata,
  detectMastraProtocolViolation,
} from "./protocol-guard";
import { type AgentResponseLanguage, likelyLanguageMismatch } from "./response-language";
import type { SSEStream } from "./stream-turn";

export const MESSAGE_DRAFT_EVENT = "message_draft";
const MIN_DRAFT_WIDTH = 160;
const MIN_INTERVAL_MS = 100;
const INTERVAL_MS_PER_CHARACTER = 0.04;
const MAX_RENDER_SHARE = 0.05;

const BOUNDARY = /\r?\n|(?<!\.)[.!?](?=\s)|[。！？]/g;
const OPEN_TAG = /<[a-z/!][^>]*$/i;
const OPEN_POSITION = /(?:位置|坐标|到|\b(?:position|coordinates?))[\s\d.,，:：=xy(（为是at-]*$/i;
const OPEN_TABLE = /(?<=^|(?:^|\n)(?!\|)[^\n]*\n)\|[^\n]*\n?$/;
const BRACKETS: Record<string, string> = { "]": "[", ")": "(", "）": "（" };

function openConstructIndex(text: string): number {
  const paragraph = Math.max(0, text.trimEnd().lastIndexOf("\n\n"));
  const open: Array<{ character: string; index: number }> = [];
  for (let index = paragraph; index < text.length; index++) {
    const character = text[index]!;
    if (character === "`") {
      if (open.at(-1)?.character === "`") open.pop();
      else open.push({ character, index });
    } else if (open.at(-1)?.character === "`") {
    } else if ("[(（".includes(character)) open.push({ character, index });
    else if (BRACKETS[character] && open.at(-1)?.character === BRACKETS[character]) open.pop();
  }
  const indexes = [
    open[0]?.index,
    ...[OPEN_TAG, OPEN_POSITION, OPEN_TABLE].map((pattern) => pattern.exec(text)?.index),
  ];
  return Math.min(...indexes.filter((index) => index !== undefined));
}

export function draftBoundary(text: string, from = 0): number {
  const ends = [...text.slice(from).matchAll(BOUNDARY)].map(
    (match) => from + match.index + match[0].length,
  );
  for (let end = ends.pop(); end !== undefined; end = ends.pop()) {
    const open = openConstructIndex(text.slice(0, end));
    if (open === Number.POSITIVE_INFINITY) return end;
    while (ends.length > 0 && ends.at(-1)! > open) ends.pop();
  }
  return from;
}

function displayWidth(text: string): number {
  return text.length + (text.match(/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/g)?.length ?? 0);
}

function exposesInternals(text: string, { internalShapeIds = [] }: AgentVisibleTextBoundary) {
  if (containsInternalCanvasMetadata(text) || CANVAS_SCHEMA_LABEL_TEST.test(text)) return true;
  const abbreviated = text.match(/[\w-]{4,}(?=\.{3}|…)/g);
  if (!abbreviated) return false;
  const prefixes = [...internalShapeIds].map((id) => id.replace(/^shape:/, "").slice(0, 4));
  return abbreviated.some((token) =>
    prefixes.some((prefix) => prefix.length === 4 && token.includes(prefix)),
  );
}

async function renderDraft(raw: string, boundary: AgentVisibleTextBoundary) {
  const closed =
    raw.lastIndexOf("<message>") > raw.lastIndexOf("</message>") ? `${raw}\n</message>` : raw;
  const violation = detectMastraProtocolViolation({
    rawText: closed,
    stopReason: "stop",
    toolNames: [],
  });
  if (violation) return null;
  const { events } = await renderFinalText(closed, boundary);
  let text = "";
  for (const { event, data } of events) {
    if (event === "text_segment_start" && text) text += "\n\n";
    if (event === "message_delta") text += (JSON.parse(data) as { text: string }).text;
  }
  return exposesInternals(text, boundary) ? null : text.trimEnd();
}

interface StreamChunk {
  type: string;
  payload?: unknown;
}

const PASSIVE_CHUNKS = new Set([
  "start",
  "finish",
  "raw",
  "response-metadata",
  "text-start",
  "text-end",
  "reasoning-start",
  "reasoning-delta",
  "reasoning-end",
  "reasoning-signature",
  "redacted-reasoning",
]);
const TOOL_CHUNKS = new Set([
  "tool-call-input-streaming-start",
  "tool-call-delta",
  "tool-call-input-streaming-end",
  "tool-call",
  "tool-output",
  "tool-result",
  "tool-error",
]);
const DELIVERED_FINISH_REASONS = new Set(["stop", "length", "max-tokens", "max_tokens"]);

function finishReason(payload: unknown): string | undefined {
  return (payload as { stepResult?: { reason?: string } } | undefined)?.stepResult?.reason;
}

export function createLiveDraft(input: {
  stream: Pick<SSEStream, "writeSSE">;
  isEligible: () => boolean;
  getBoundary: () => AgentVisibleTextBoundary;
  getResponseLanguage: () => AgentResponseLanguage | undefined;
  publish: (text: string) => Promise<boolean>;
  now?: () => number;
}) {
  const now = input.now ?? (() => performance.now());
  let raw = "";
  let cut = 0;
  let shown = "";
  let phase: "off" | "drafting" | "tools" | "accepted" = "off";
  let nextRenderAt = 0;
  let pendingWrites = 0;
  function send(event: { reset?: true; text?: string }) {
    pendingWrites++;
    void input.stream
      .writeSSE({ event: MESSAGE_DRAFT_EVENT, data: JSON.stringify(event) })
      .catch(() => undefined)
      .finally(() => {
        pendingWrites--;
      });
  }

  function reset() {
    phase = "off";
    raw = "";
    cut = 0;
    if (shown) send({ reset: true });
    shown = "";
  }

  async function publish() {
    const published = await input.publish(raw).catch(() => false);
    if (published) shown = "";
    reset();
  }

  async function append(delta: string) {
    raw += delta;
    if (pendingWrites > 0 || now() < nextRenderAt) return;
    const end = draftBoundary(raw, cut);
    if (end === cut) return;
    if (!input.isEligible()) return reset();
    const startedAt = now();
    const candidate = raw.slice(0, end);
    const text = await renderDraft(candidate, input.getBoundary());
    if (text === null || likelyLanguageMismatch(candidate, input.getResponseLanguage())) {
      return reset();
    }
    cut = end;
    const finishedAt = now();
    nextRenderAt =
      finishedAt +
      Math.max(
        MIN_INTERVAL_MS,
        text.length * INTERVAL_MS_PER_CHARACTER,
        (finishedAt - startedAt) / MAX_RENDER_SHARE,
      );
    if (text === shown || (!shown && displayWidth(text) < MIN_DRAFT_WIDTH)) return;
    if (text.startsWith(shown)) send({ text: text.slice(shown.length) });
    else send({ reset: true, text });
    shown = text;
  }

  return {
    async handle({ type, payload }: StreamChunk): Promise<void> {
      if (type === "step-start") {
        if (phase === "accepted") await publish();
        else reset();
        phase = input.isEligible() ? "drafting" : "off";
        return;
      }
      if (phase === "off" || PASSIVE_CHUNKS.has(type)) return;
      if (type === "text-delta") {
        const { text } = payload as { text: string };
        if (phase === "drafting") await append(text).catch(reset);
        else raw += text;
        return;
      }
      if (shown && TOOL_CHUNKS.has(type)) {
        if (phase === "drafting") phase = "tools";
        return;
      }
      if (phase === "tools" && type === "tool-call-suspended") return publish();
      if (type === "step-finish") {
        const reason = finishReason(payload) ?? "";
        if (phase === "tools" && reason === "tool-calls") {
          phase = "accepted";
          return;
        }
        if (phase === "drafting" && DELIVERED_FINISH_REASONS.has(reason)) {
          phase = "off";
          return;
        }
      }
      reset();
    },
    reset,
  };
}
