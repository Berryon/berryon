/**
 * Pure helpers for GptImageSizeInput. Extracted so logic is testable with
 * node:test (apps/web has no jsdom setup).
 */

import type { AspectRatio } from "@repo/shared";

export type GptImageSizePreset = {
  label: string;
  ratio: AspectRatio;
  width: number;
  height: number;
};

export const GPT2_PRESETS = [
  { label: "1:1", ratio: "1:1", width: 1024, height: 1024 },
  { label: "3:2", ratio: "3:2", width: 1536, height: 1024 },
  { label: "2:3", ratio: "2:3", width: 1024, height: 1536 },
  { label: "4:3", ratio: "4:3", width: 1280, height: 960 },
  { label: "3:4", ratio: "3:4", width: 960, height: 1280 },
  { label: "16:9", ratio: "16:9", width: 1536, height: 864 },
  { label: "9:16", ratio: "9:16", width: 864, height: 1536 },
  { label: "1:1 4K", ratio: "1:1", width: 2880, height: 2880 },
  { label: "3:2 4K", ratio: "3:2", width: 3504, height: 2336 },
  { label: "2:3 4K", ratio: "2:3", width: 2336, height: 3504 },
  { label: "16:9 4K", ratio: "16:9", width: 3840, height: 2160 },
  { label: "9:16 4K", ratio: "9:16", width: 2160, height: 3840 },
] as const;

export type GptPresetLabel = (typeof GPT2_PRESETS)[number]["label"];

export function getGptPresetByLabel(label: string | undefined | null): GptImageSizePreset | null {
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
