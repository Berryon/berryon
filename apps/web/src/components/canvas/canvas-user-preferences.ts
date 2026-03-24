export function getDefaultCanvasUserPreferences(resolvedTheme: "light" | "dark") {
  return {
    colorScheme: resolvedTheme,
    isPasteAtCursorMode: true,
    isSnapMode: true,
  } as const;
}
