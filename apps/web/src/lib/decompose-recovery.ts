export function readDecomposeRecovery(meta: unknown) {
  if (!meta || typeof meta !== "object" || !("decompose" in meta)) return null;
  const value = meta.decompose;
  if (!value || typeof value !== "object") return null;
  if (
    !("taskId" in value) ||
    typeof value.taskId !== "string" ||
    !value.taskId ||
    ("sourceShapeId" in value && (typeof value.sourceShapeId !== "string" || !value.sourceShapeId))
  )
    return null;
  return {
    taskId: value.taskId,
    ...("sourceShapeId" in value ? { sourceShapeId: value.sourceShapeId as string } : {}),
  };
}

export function collectDecomposeRecovery(
  shapes: Array<{ id: string; type: string; meta: unknown }>,
) {
  return shapes.flatMap((shape) => {
    const context = shape.type === "image" ? readDecomposeRecovery(shape.meta) : null;
    return context ? [{ ...context, placeholderShapeId: shape.id }] : [];
  });
}
