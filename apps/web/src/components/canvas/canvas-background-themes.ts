import { useSyncExternalStore } from "react";

export const CANVAS_BACKGROUND_THEMES = [
  {
    id: "obsidian",
    background: "#0e0e11",
    dot: "rgba(232, 235, 242, 0.15)",
  },
  {
    id: "graphite",
    background: "#15161a",
    dot: "rgba(220, 224, 232, 0.16)",
  },
  {
    id: "midnight",
    background: "#0d1420",
    dot: "rgba(132, 171, 222, 0.2)",
  },
  {
    id: "plum",
    background: "#17111b",
    dot: "rgba(197, 150, 210, 0.18)",
  },
] as const;

export type CanvasBackgroundThemeId = (typeof CANVAS_BACKGROUND_THEMES)[number]["id"];

export const DEFAULT_CANVAS_BACKGROUND_THEME_ID: CanvasBackgroundThemeId = "obsidian";

const CANVAS_BACKGROUND_THEME_STORAGE_KEY = "berryon:canvas-background-theme";
const listeners = new Set<() => void>();
let currentThemeId: CanvasBackgroundThemeId | null = null;

export function isCanvasBackgroundThemeId(value: unknown): value is CanvasBackgroundThemeId {
  return CANVAS_BACKGROUND_THEMES.some((theme) => theme.id === value);
}

function readStoredThemeId(): CanvasBackgroundThemeId {
  if (currentThemeId) return currentThemeId;
  if (typeof window === "undefined") return DEFAULT_CANVAS_BACKGROUND_THEME_ID;

  try {
    const storedThemeId = window.localStorage.getItem(CANVAS_BACKGROUND_THEME_STORAGE_KEY);
    currentThemeId = isCanvasBackgroundThemeId(storedThemeId)
      ? storedThemeId
      : DEFAULT_CANVAS_BACKGROUND_THEME_ID;
  } catch {
    currentThemeId = DEFAULT_CANVAS_BACKGROUND_THEME_ID;
  }

  return currentThemeId;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setCanvasBackgroundTheme(themeId: CanvasBackgroundThemeId) {
  if (readStoredThemeId() === themeId) return;
  currentThemeId = themeId;

  try {
    window.localStorage.setItem(CANVAS_BACKGROUND_THEME_STORAGE_KEY, themeId);
  } catch {
    // Keep the selection for this session when storage is unavailable.
  }

  for (const listener of listeners) listener();
}

export function useCanvasBackgroundTheme() {
  const themeId = useSyncExternalStore(
    subscribe,
    readStoredThemeId,
    () => DEFAULT_CANVAS_BACKGROUND_THEME_ID,
  );
  const theme =
    CANVAS_BACKGROUND_THEMES.find((candidate) => candidate.id === themeId) ??
    CANVAS_BACKGROUND_THEMES[0];

  return { theme, themeId, setThemeId: setCanvasBackgroundTheme };
}
