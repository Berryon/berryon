/**
 * Pure helpers for GptImageSizeInput. Extracted so logic is testable with
 * node:test (apps/web has no jsdom setup). The React component consumes
 * these + validateGptImage2Dimensions from @repo/shared.
 */
import { validateGptImage2Dimensions } from "@repo/shared";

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

/** Snap to nearest multiple of 16. Floors at 16 (never returns 0 or negative). */
export function roundTo16(n: number): number {
  return Math.max(16, Math.round(n / 16) * 16);
}

/**
 * Given current W/H and a new width, compute the new height that preserves
 * the current aspect ratio, rounded to a multiple of 16.
 *
 * Defensive: if currentWidth is 0, returns newWidth (square fallback).
 */
export function scaleLockedHeight(input: {
  currentWidth: number;
  currentHeight: number;
  newWidth: number;
}): number {
  if (input.currentWidth <= 0) return roundTo16(input.newWidth);
  const ratio = input.currentHeight / input.currentWidth;
  return roundTo16(input.newWidth * ratio);
}

/**
 * Given current W/H and a new height, compute the new width that preserves
 * the current aspect ratio, rounded to a multiple of 16.
 *
 * Defensive: if currentHeight is 0, returns newHeight (square fallback).
 */
export function scaleLockedWidth(input: {
  currentWidth: number;
  currentHeight: number;
  newHeight: number;
}): number {
  if (input.currentHeight <= 0) return roundTo16(input.newHeight);
  const ratio = input.currentWidth / input.currentHeight;
  return roundTo16(input.newHeight * ratio);
}

export type CommitResult = { ok: true; value: number } | { ok: false };

/**
 * Parse a raw input string and decide whether to commit it as a width or height.
 * Validates the candidate axis in isolation (partner dimension validation is the
 * consumer's responsibility — see floating-action-bar's dimsInvalid).
 */
export function tryCommitDimension(input: { raw: string; partner: number }): CommitResult {
  const trimmed = input.raw.trim();
  if (trimmed.length === 0) return { ok: false };
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return { ok: false };
  // Validate against (parsed, parsed) so we get a same-axis-only verdict —
  // partner-axis problems (ratio > 3:1, total pixels too high) are reported
  // by the existing red error text in the consumer, not blocking commit.
  if (validateGptImage2Dimensions(parsed, parsed) !== null) return { ok: false };
  return { ok: true, value: parsed };
}
