export const STORYBOARD_SHOT_TYPE_OPTIONS = [
  { value: "", labelKey: "dash" },
  { value: "close-up", labelKey: "close-up" },
  { value: "medium", labelKey: "medium" },
  { value: "wide", labelKey: "wide" },
  { value: "aerial", labelKey: "aerial" },
  { value: "pov", labelKey: "pov" },
  { value: "over-shoulder", labelKey: "over-shoulder" },
  { value: "extreme-close-up", labelKey: "extremeCloseUp" },
  { value: "panorama", labelKey: "panorama" },
  { value: "medium-close-up", labelKey: "mediumCloseUp" },
] as const;

const LEGACY_STORYBOARD_SHOT_TYPE_MAP: Record<string, string> = {
  极致特写: "extreme-close-up",
  全景: "panorama",
  近景: "medium-close-up",
};

export function normalizeStoryboardShotType(value: string): string {
  return LEGACY_STORYBOARD_SHOT_TYPE_MAP[value] ?? value;
}

export function getStoryboardShotTypeLabelKey(value: string) {
  const normalized = normalizeStoryboardShotType(value);
  return STORYBOARD_SHOT_TYPE_OPTIONS.find((option) => option.value === normalized)?.labelKey;
}
