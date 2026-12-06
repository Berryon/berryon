import type { EmitActionContext } from "./tool-execution";

export type VerifyCopy = (
  items: string[],
  sources: string[],
) => Promise<{ index: number; supported: boolean; quote: string }[]>;

function normalized(text: string) {
  return text
    .normalize("NFKC")
    .replace(/\b(?:USD|US\$)\s*(?=\d)/g, "US$")
    .replace(/\bEUR\s*(?=\d)|€\s*(?=\d)/g, "€")
    .replace(/\bGBP\s*(?=\d)|£\s*(?=\d)/g, "£")
    .replace(/\b(?:RMB|CNY)\s*(?=\d)/g, "CNY")
    .replace(/\s+/gu, " ")
    .trim();
}

function selectedCopyAssets(ctx: EmitActionContext, referenceIds: unknown) {
  const ids = new Set(ctx.canvasContext?.selectedShapeIds);
  const requested = new Set(Array.isArray(referenceIds) ? referenceIds : []);
  for (const ref of ctx.referenceCatalog ?? []) {
    if (
      (ref.currentTurn || requested.has(ref.id)) &&
      (ref.source === "attached" || ref.source === "selected_shape")
    ) {
      ids.add(ref.id);
      if (ref.shapeId) ids.add(ref.shapeId);
    }
  }
  return ids;
}

export async function unsupportedGenerationCopy(
  lines: string[],
  ctx: EmitActionContext,
  readCards: (ids: string[]) => Promise<string[]>,
  referenceIds?: unknown,
): Promise<string[]> {
  if (!lines.length) return [];
  const ids = selectedCopyAssets(ctx, referenceIds);
  const selectedText = (ctx.canvasContext?.shapes ?? [])
    .filter((shape) => ids.has(shape.id))
    .flatMap(({ props }) => [props?.text, props?.content, props?.title, props?.committedIdentity])
    .filter((value): value is string => typeof value === "string");
  const sources = [
    ...(ctx.copySources ?? [ctx.userMessage ?? ""]),
    ...selectedText,
    ctx.brandContext?.brandName ?? "",
    ...(ctx.brandContext?.mustUse ?? []),
  ].filter(Boolean);
  // Match complete source values. A substring could be part of a larger price,
  // an exclusion, or a different product's claim.
  const exact = new Set(sources.map(normalized));
  const pending = [...new Set(lines)].filter((line) => !exact.has(normalized(line)));
  if (!pending.length) return [];
  try {
    if (ids.size) {
      const cards = await readCards([...ids]);
      sources.push(...cards);
    }
    if (!ctx.verifyCopy) return pending;
    // Keep whole evidence entries so truncation cannot change their meaning.
    let remaining = 16000;
    const evidence = [...new Set(sources)].filter((source) => {
      if (source.length + 1 > remaining) return false;
      remaining -= source.length + 1;
      return true;
    });
    if (!evidence.length) return pending;
    const results = await ctx.verifyCopy(pending, evidence);
    if (results.length !== pending.length) return pending;
    return pending.filter((_, i) => {
      const { index, supported, quote } = results[i];
      return (
        index !== i ||
        !supported ||
        !quote.trim() ||
        !evidence.some((source) => source.includes(quote))
      );
    });
  } catch {
    ctx.abortSignal?.throwIfAborted();
    return pending;
  }
}
