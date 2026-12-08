import { useSyncExternalStore } from "react";
import { deriveCanvasDotColor, normalizeHexColor } from "@/lib/canvas-color-utils";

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
export const CUSTOM_CANVAS_BACKGROUND_ID = "custom";
export type CanvasBackgroundSelection =
  | CanvasBackgroundThemeId
  | typeof CUSTOM_CANVAS_BACKGROUND_ID;
export interface CanvasBackgroundTheme {
  id: CanvasBackgroundSelection;
  background: string;
  dot: string;
}

export const DEFAULT_CANVAS_BACKGROUND_THEME_ID: CanvasBackgroundThemeId = "obsidian";
export const DEFAULT_CUSTOM_CANVAS_BACKGROUND_HEX = "#1E1E24";

const CANVAS_BACKGROUND_THEME_STORAGE_KEY = "berryon:canvas-background-theme";
const CANVAS_CUSTOM_BACKGROUND_STORAGE_KEY = "berryon:canvas-custom-bg-hex";
const listeners = new Set<() => void>();
let currentSelection: CanvasBackgroundSelection | null = null;
let currentCustomHex: string | null = null;

export function isCanvasBackgroundThemeId(value: unknown): value is CanvasBackgroundThemeId {
  return CANVAS_BACKGROUND_THEMES.some((theme) => theme.id === value);
}

function readStorage(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Keep the selection for this session when storage is unavailable.
  }
}

function readSelection(): CanvasBackgroundSelection {
  if (currentSelection) return currentSelection;
  if (typeof window === "undefined") return DEFAULT_CANVAS_BACKGROUND_THEME_ID;
  const stored = readStorage(CANVAS_BACKGROUND_THEME_STORAGE_KEY);
  currentSelection =
    stored === CUSTOM_CANVAS_BACKGROUND_ID || isCanvasBackgroundThemeId(stored)
      ? stored
      : DEFAULT_CANVAS_BACKGROUND_THEME_ID;
  return currentSelection;
}

function readCustomHex(): string {
  if (currentCustomHex) return currentCustomHex;
  if (typeof window === "undefined") return DEFAULT_CUSTOM_CANVAS_BACKGROUND_HEX;
  currentCustomHex =
    normalizeHexColor(readStorage(CANVAS_CUSTOM_BACKGROUND_STORAGE_KEY) ?? "") ??
    DEFAULT_CUSTOM_CANVAS_BACKGROUND_HEX;
  return currentCustomHex;
}

// One string snapshot keeps useSyncExternalStore stable across both values.
function readSnapshot() {
  return `${readSelection()}|${readCustomHex()}`;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit() {
  for (const listener of listeners) listener();
}

export function setCanvasBackgroundTheme(themeId: CanvasBackgroundSelection) {
  if (readSelection() === themeId) return;
  currentSelection = themeId;
  writeStorage(CANVAS_BACKGROUND_THEME_STORAGE_KEY, themeId);
  emit();
}

/** Persists a custom canvas color and switches the canvas to it. Invalid hex input is ignored. */
export function setCustomCanvasBackgroundHex(hex: string) {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return;
  if (readCustomHex() === normalized && readSelection() === CUSTOM_CANVAS_BACKGROUND_ID) return;
  currentCustomHex = normalized;
  currentSelection = CUSTOM_CANVAS_BACKGROUND_ID;
  writeStorage(CANVAS_CUSTOM_BACKGROUND_STORAGE_KEY, normalized);
  writeStorage(CANVAS_BACKGROUND_THEME_STORAGE_KEY, CUSTOM_CANVAS_BACKGROUND_ID);
  emit();
}

export function resolveCanvasBackgroundTheme(
  selection: CanvasBackgroundSelection,
  customHex: string,
): CanvasBackgroundTheme {
  if (selection === CUSTOM_CANVAS_BACKGROUND_ID) {
    return { id: selection, background: customHex, dot: deriveCanvasDotColor(customHex) };
  }
  return (
    CANVAS_BACKGROUND_THEMES.find((candidate) => candidate.id === selection) ??
    CANVAS_BACKGROUND_THEMES[0]
  );
}

export function useCanvasBackgroundTheme() {
  const snapshot = useSyncExternalStore(
    subscribe,
    readSnapshot,
    () => `${DEFAULT_CANVAS_BACKGROUND_THEME_ID}|${DEFAULT_CUSTOM_CANVAS_BACKGROUND_HEX}`,
  );
  const [themeId, customHex] = snapshot.split("|") as [CanvasBackgroundSelection, string];
  const theme = resolveCanvasBackgroundTheme(themeId, customHex);

  return {
    theme,
    themeId,
    customHex,
    setThemeId: setCanvasBackgroundTheme,
    setCustomHex: setCustomCanvasBackgroundHex,
  };
}
