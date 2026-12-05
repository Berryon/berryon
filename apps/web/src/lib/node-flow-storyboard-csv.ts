import { NODE_FLOW_MUSIC_TRACKS, NODE_FLOW_SHOT_SIZES, type NodeFlowDocument } from "@repo/shared";
import {
  buildNodeFlowTimeline,
  type NodeFlowMusicTrack,
  type NodeFlowShotSize,
  type NodeFlowTimelineAudioPlan,
  type NodeFlowTimelinePlan,
  type NodeFlowTimelineTransition,
  updateNodeFlowTimelineShot,
  withNodeFlowTimeline,
} from "./node-flow-timeline";

/**
 * P0 #3 storyboard import/export: editable shot metadata as a CSV sheet and a portable film
 * template. Both are pure (no DOM, no network) and operate on the effective timeline plan, so the
 * explicit shot order, trims, voiceovers and custom music URL stay owned by the document.
 *
 * CSV only carries the human-editable storyboard columns (shot number, size, duration, narration,
 * dialogue, status). Film templates carry the reusable direction (transition, soundtrack knobs,
 * per-shot metadata) without asset URLs or trims, so they can be shared between projects.
 */

const FILM_TEMPLATE_FORMAT = "berryon-film-template";
const CSV_HEADER = "shot,shot_size,duration_seconds,narration,dialogue,status";
const NARRATION_MAX_LENGTH = 300;
const DIALOGUE_MAX_LENGTH = 500;

const SHOT_SIZE_SET: ReadonlySet<string> = new Set(NODE_FLOW_SHOT_SIZES);
const MUSIC_TRACK_SET: ReadonlySet<string> = new Set(NODE_FLOW_MUSIC_TRACKS);

function isShotSize(value: unknown): value is NodeFlowShotSize {
  return typeof value === "string" && SHOT_SIZE_SET.has(value);
}

function isMusicTrack(value: unknown): value is NodeFlowMusicTrack {
  return typeof value === "string" && MUSIC_TRACK_SET.has(value);
}

function normalizeNarrationText(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, NARRATION_MAX_LENGTH) : "";
}

function normalizeDialogueText(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, DIALOGUE_MAX_LENGTH) : "";
}

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

export interface NodeFlowStoryboardCsvRow {
  /** 1-based shot number in the effective plan order. */
  shotIndex: number;
  shotSize: NodeFlowShotSize | null;
  narration: string;
  dialogue: string;
}

/** Storyboard columns fold inner line breaks so the CSV stays one physical record per shot. */
function formatCsvField(value: string): string {
  const folded = value.replace(/\s*\r?\n\s*/g, " ").trim();
  return /[",\r\n]/.test(folded) ? `"${folded.replace(/"/g, '""')}"` : folded;
}

function formatCsvDuration(duration: number): string {
  return Number.isFinite(duration) && duration > 0 ? duration.toFixed(1) : "0.0";
}

/** Deterministic UTF-8 storyboard CSV (no BOM, `\n` line endings, trailing newline). */
export function buildNodeFlowStoryboardCsv(plan: NodeFlowTimelinePlan): string {
  const lines = [CSV_HEADER];
  plan.shots.forEach((shot, index) => {
    lines.push(
      [
        String(index + 1),
        shot.shotSize ?? "",
        formatCsvDuration(shot.duration),
        formatCsvField(shot.narration),
        formatCsvField(shot.dialogue),
        formatCsvField(shot.status),
      ].join(","),
    );
  });
  return `${lines.join("\n")}\n`;
}

/** RFC-4180-style scanner: quoted fields may contain commas, quotes and newlines. */
function scanCsvRecords(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let inQuotes = false;
  let index = 0;
  while (index < text.length) {
    const char = text[index] ?? "";
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }
        inQuotes = false;
        index += 1;
        continue;
      }
      field += char;
      index += 1;
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      index += 1;
      continue;
    }
    if (char === ",") {
      record.push(field);
      field = "";
      index += 1;
      continue;
    }
    if (char === "\n" || char === "\r") {
      record.push(field);
      records.push(record);
      record = [];
      field = "";
      index += char === "\r" && text[index + 1] === "\n" ? 2 : 1;
      continue;
    }
    field += char;
    index += 1;
  }
  if (field.length > 0 || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  return records;
}

function normalizeHeaderCell(cell: string): string {
  return cell.trim().toLowerCase().replace(/\s+/g, "");
}

function isBlankRecord(record: readonly string[]): boolean {
  return record.every((cell) => cell.trim() === "");
}

/**
 * Parse a storyboard CSV. Tolerates a UTF-8 BOM, CRLF/CR line endings, blank lines, quoted cells
 * and extra columns; only the shot/shot_size/narration/dialogue columns are read. Bad shot numbers
 * are reported and skipped; unknown shot sizes are reported with a null size. Text values are kept
 * exactly as they appear in the cell.
 */
export function parseNodeFlowStoryboardCsv(text: string): {
  rows: NodeFlowStoryboardCsvRow[];
  errors: string[];
} {
  const rows: NodeFlowStoryboardCsvRow[] = [];
  const errors: string[] = [];
  if (typeof text !== "string" || !text.trim()) return { rows, errors: ["CSV is empty"] };
  const records = scanCsvRecords(text.replace(/^\uFEFF/, "")).filter(
    (record) => !isBlankRecord(record),
  );
  if (records.length === 0) return { rows, errors: ["CSV is empty"] };

  const header = (records[0] ?? []).map(normalizeHeaderCell);
  const shotColumn = header.indexOf("shot");
  if (shotColumn === -1) return { rows, errors: ['CSV header must contain a "shot" column'] };
  const shotSizeColumn = header.indexOf("shot_size");
  const narrationColumn = header.indexOf("narration");
  const dialogueColumn = header.indexOf("dialogue");
  const seen = new Set<number>();

  records.slice(1).forEach((record, rowOffset) => {
    const rowNumber = rowOffset + 1;
    const cell = (column: number) => (column === -1 ? "" : (record[column] ?? ""));
    const shotText = cell(shotColumn).trim();
    const shotIndex = Number(shotText);
    if (!shotText || !Number.isInteger(shotIndex) || shotIndex <= 0) {
      errors.push(`Row ${rowNumber}: invalid shot index "${shotText}"`);
      return;
    }
    if (seen.has(shotIndex)) {
      errors.push(`Row ${rowNumber}: duplicate shot ${shotIndex}`);
      return;
    }
    seen.add(shotIndex);
    const rawShotSize = cell(shotSizeColumn).trim();
    let shotSize: NodeFlowShotSize | null = null;
    if (rawShotSize) {
      if (isShotSize(rawShotSize)) shotSize = rawShotSize;
      else errors.push(`Row ${rowNumber}: unknown shot_size "${rawShotSize}"`);
    }
    rows.push({
      shotIndex,
      shotSize,
      narration: cell(narrationColumn),
      dialogue: cell(dialogueColumn),
    });
  });
  return { rows, errors };
}

/**
 * Apply parsed CSV rows to the current effective plan by 1-based shot number. Rows are authoritative
 * for shot size/narration/dialogue (an empty cell clears that field); out-of-range rows are ignored.
 * The document is never mutated and identical metadata returns it by reference.
 */
export function applyNodeFlowStoryboardCsv(
  document: NodeFlowDocument,
  rows: readonly NodeFlowStoryboardCsvRow[],
): NodeFlowDocument {
  if (!Array.isArray(rows) || rows.length === 0) return document;
  const plan = buildNodeFlowTimeline(document);
  if (plan.shots.length === 0) return document;

  const rowsByShot = new Map<number, NodeFlowStoryboardCsvRow>();
  for (const row of rows) {
    if (!row || !Number.isInteger(row.shotIndex) || row.shotIndex <= 0) continue;
    if (!rowsByShot.has(row.shotIndex)) rowsByShot.set(row.shotIndex, row);
  }

  const updates: Array<{
    nodeId: string;
    shotSize: NodeFlowShotSize | null;
    narration: string;
    dialogue: string;
  }> = [];
  plan.shots.forEach((shot, index) => {
    const row = rowsByShot.get(index + 1);
    if (!row) return;
    const shotSize = isShotSize(row.shotSize) ? row.shotSize : null;
    const narration = normalizeNarrationText(row.narration);
    const dialogue = normalizeDialogueText(row.dialogue);
    if (shot.shotSize === shotSize && shot.narration === narration && shot.dialogue === dialogue)
      return;
    updates.push({ nodeId: shot.nodeId, shotSize, narration, dialogue });
  });
  if (updates.length === 0) return document;

  let next = document;
  for (const update of updates) {
    next = updateNodeFlowTimelineShot(next, update.nodeId, {
      shotSize: update.shotSize,
      narration: update.narration,
      dialogue: update.dialogue,
    });
  }
  return next;
}

/** Portable, asset-free direction template for a film (P0 #3). */
export interface NodeFlowFilmTemplate {
  format: "berryon-film-template";
  version: 1;
  transition: NodeFlowTimelineTransition;
  audio: {
    musicTrack: NodeFlowMusicTrack;
    musicVolume: number;
    shotAudioVolume: number;
    duckMusic: boolean;
  };
  shots: Array<{
    shotSize: NodeFlowShotSize | null;
    narration: string;
    dialogue: string;
  }>;
}

export function buildNodeFlowFilmTemplate(plan: NodeFlowTimelinePlan): NodeFlowFilmTemplate {
  return {
    format: FILM_TEMPLATE_FORMAT,
    version: 1,
    transition: plan.transition,
    audio: {
      musicTrack: plan.audio.musicTrack,
      musicVolume: plan.audio.musicVolume,
      shotAudioVolume: plan.audio.shotAudioVolume,
      duckMusic: plan.audio.duckMusic,
    },
    shots: plan.shots.map((shot) => ({
      shotSize: shot.shotSize,
      narration: normalizeNarrationText(shot.narration),
      dialogue: normalizeDialogueText(shot.dialogue),
    })),
  };
}

function isUnitVolume(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseTemplateShots(
  value: unknown,
  errors: string[],
): NodeFlowFilmTemplate["shots"] | null {
  if (!Array.isArray(value)) {
    errors.push("Film template shots must be an array");
    return null;
  }
  const shots: NodeFlowFilmTemplate["shots"] = [];
  value.forEach((entry, index) => {
    if (!isRecord(entry)) {
      errors.push(`Film template shots[${index}] must be an object`);
      return;
    }
    const shotSize = entry.shotSize;
    if (shotSize !== null && !isShotSize(shotSize)) {
      errors.push(`Film template shots[${index}].shotSize must be null or a known shot size`);
    }
    if (typeof entry.narration !== "string") {
      errors.push(`Film template shots[${index}].narration must be a string`);
    }
    if (typeof entry.dialogue !== "string") {
      errors.push(`Film template shots[${index}].dialogue must be a string`);
    }
    shots.push({
      shotSize: isShotSize(shotSize) ? shotSize : null,
      narration: typeof entry.narration === "string" ? entry.narration : "",
      dialogue: typeof entry.dialogue === "string" ? entry.dialogue : "",
    });
  });
  return shots;
}

function parseTemplateAudio(
  value: unknown,
  errors: string[],
): NodeFlowFilmTemplate["audio"] | null {
  if (!isRecord(value)) {
    errors.push("Film template audio must be an object");
    return null;
  }
  if (!isMusicTrack(value.musicTrack)) errors.push("Film template audio.musicTrack is unknown");
  if (!isUnitVolume(value.musicVolume))
    errors.push("Film template audio.musicVolume must be between 0 and 1");
  if (!isUnitVolume(value.shotAudioVolume))
    errors.push("Film template audio.shotAudioVolume must be between 0 and 1");
  if (typeof value.duckMusic !== "boolean")
    errors.push("Film template audio.duckMusic must be a boolean");
  return {
    musicTrack: isMusicTrack(value.musicTrack) ? value.musicTrack : "none",
    musicVolume: isUnitVolume(value.musicVolume) ? value.musicVolume : 0,
    shotAudioVolume: isUnitVolume(value.shotAudioVolume) ? value.shotAudioVolume : 0,
    duckMusic: typeof value.duckMusic === "boolean" ? value.duckMusic : false,
  };
}

/**
 * Parse a film-template JSON file. The returned template is canonical (extra fields dropped) and is
 * null whenever any format/version/field validation fails, with one or more localized-neutral
 * error strings for the UI.
 */
export function parseNodeFlowFilmTemplate(text: string): {
  template: NodeFlowFilmTemplate | null;
  errors: string[];
} {
  const errors: string[] = [];
  if (typeof text !== "string" || !text.trim()) {
    return { template: null, errors: ["Film template is empty"] };
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { template: null, errors: ["Film template is not valid JSON"] };
  }
  if (!isRecord(value)) {
    return { template: null, errors: ["Film template must be a JSON object"] };
  }
  if (value.format !== FILM_TEMPLATE_FORMAT)
    errors.push(`Film template format must be "${FILM_TEMPLATE_FORMAT}"`);
  if (value.version !== 1) errors.push("Film template version must be 1");
  const transition =
    value.transition === "cut" || value.transition === "fade" ? value.transition : null;
  if (!transition) errors.push("Film template transition must be cut or fade");
  const audio = parseTemplateAudio(value.audio, errors);
  const shots = parseTemplateShots(value.shots, errors);
  if (errors.length > 0 || !transition || !audio || !shots) {
    return { template: null, errors: errors.length > 0 ? errors : ["Film template is invalid"] };
  }
  return {
    template: { format: FILM_TEMPLATE_FORMAT, version: 1, transition, audio, shots },
    errors: [],
  };
}

/**
 * Apply a film template to the document. Requires exactly one template shot per current video shot;
 * otherwise the document is returned untouched by reference. Applies transition, the four soundtrack
 * knobs and per-shot storyboard metadata while preserving each shot's trims, voiceover and the
 * current custom music URL/name (templates never carry asset URLs).
 */
export function applyNodeFlowFilmTemplate(
  document: NodeFlowDocument,
  template: NodeFlowFilmTemplate,
): NodeFlowDocument {
  const plan = buildNodeFlowTimeline(document);
  if (!template || !Array.isArray(template.shots) || template.shots.length !== plan.shots.length)
    return document;

  const transition: NodeFlowTimelineTransition =
    template.transition === "cut" || template.transition === "fade"
      ? template.transition
      : plan.transition;
  const audio: NodeFlowTimelineAudioPlan = {
    ...plan.audio,
    musicTrack: isMusicTrack(template.audio?.musicTrack)
      ? template.audio.musicTrack
      : plan.audio.musicTrack,
    musicVolume: clampVolume(template.audio?.musicVolume, plan.audio.musicVolume),
    shotAudioVolume: clampVolume(template.audio?.shotAudioVolume, plan.audio.shotAudioVolume),
    duckMusic:
      typeof template.audio?.duckMusic === "boolean"
        ? template.audio.duckMusic
        : plan.audio.duckMusic,
  };
  const shots = plan.shots.map((shot, index) => {
    const metadata = template.shots[index];
    return {
      ...shot,
      shotSize: isShotSize(metadata?.shotSize) ? metadata.shotSize : null,
      narration: normalizeNarrationText(metadata?.narration),
      dialogue: normalizeDialogueText(metadata?.dialogue),
    };
  });
  return withNodeFlowTimeline(document, { ...plan, transition, audio, shots });
}
