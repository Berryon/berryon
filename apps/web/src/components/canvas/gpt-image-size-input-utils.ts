/**
 * Pure helpers for GptImageSizeInput. Extracted so logic is testable with
 * node:test (apps/web has no jsdom setup).
 */

export const GPT2_PRESETS = [
  { label: "1:1", width: 1024, height: 1024 },
  { label: "3:2", width: 1536, height: 1024 },
  { label: "2:3", width: 1024, height: 1536 },
  { label: "4:3", width: 1280, height: 960 },
  { label: "3:4", width: 960, height: 1280 },
  { label: "16:9", width: 1536, height: 864 },
  { label: "9:16", width: 864, height: 1536 },
] as const;

export type GptPresetLabel = (typeof GPT2_PRESETS)[number]["label"];

export function getGptPresetByLabel(
  label: string | undefined | null,
): (typeof GPT2_PRESETS)[number] | null {
  return GPT2_PRESETS.find((preset) => preset.label === label) ?? null;
}

export function isGptPresetActive(
  selectedPresetLabel: GptPresetLabel | null,
  presetLabel: GptPresetLabel,
): boolean {
  return selectedPresetLabel === presetLabel;
}

/**
 * Given current W/H and a new width, compute the new height that preserves
 * the current aspect ratio.
 *
 * Defensive: if currentWidth is 0, returns newWidth (square fallback).
 */
export function scaleLockedHeight(input: {
  currentWidth: number;
  currentHeight: number;
  newWidth: number;
}): number {
  if (input.currentWidth <= 0) return input.newWidth;
  const ratio = input.currentHeight / input.currentWidth;
  return input.newWidth * ratio;
}

/**
 * Given current W/H and a new height, compute the new width that preserves
 * the current aspect ratio.
 *
 * Defensive: if currentHeight is 0, returns newHeight (square fallback).
 */
export function scaleLockedWidth(input: {
  currentWidth: number;
  currentHeight: number;
  newHeight: number;
}): number {
  if (input.currentHeight <= 0) return input.newHeight;
  const ratio = input.currentWidth / input.currentHeight;
  return input.newHeight * ratio;
}

export type CommitResult = { ok: true; value: number } | { ok: false };

/** Parse a raw input string. Full validation belongs to the visible error state. */
export function tryCommitDimension(input: { raw: string }): CommitResult {
  const trimmed = input.raw.trim();
  if (trimmed.length === 0) return { ok: false };
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return { ok: false };
  return { ok: true, value: parsed };
}
