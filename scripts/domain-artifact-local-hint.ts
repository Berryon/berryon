export function localProcessingHint(page: { id: string; kind: string }): string {
  const hints: Record<string, string> = {
    "webp-to-jpg": "Nothing is uploaded.",
    sprite: "FREE AND LOCAL",
  };
  return hints[page.id] ?? hints[page.kind] ?? "LOCAL FIRST";
}
