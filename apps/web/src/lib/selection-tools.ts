/** Decide from the whole selection, not a filtered subset of its objects. */
export function getSelectionTools(shapes: readonly { type: string }[]) {
  if (!shapes.length) return null;
  if (shapes.every((s) => s.type === "text")) return "text";
  if (shapes.every((s) => s.type === "image" || s.type === "video")) return "media";
  if (shapes.length === 1 && shapes[0].type === "vector-box") return "vector";
  if (shapes.length > 1 || shapes[0].type === "group") return "objects";
  return null;
}
