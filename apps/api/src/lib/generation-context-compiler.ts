import {
  type BrandContext,
  buildBrandFontPrompt,
  type GenerationTaskMetadata,
  type MoodboardContext,
} from "@repo/shared";

interface CompileGenerationContextInput {
  model?: string;
  prompt: string;
  visibleCopy?: string[];
  negativePrompt?: string;
  referenceImages?: string[];
  brandContext?: BrandContext;
  moodboardContext?: MoodboardContext | null;
  referenceLimit: number;
  applyMoodboardReferences?: boolean;
}

export interface CompiledGenerationContext {
  prompt: string;
  negativePrompt?: string;
  referenceImages?: string[];
  metadata?: GenerationTaskMetadata;
}

export function compileGenerationContext(
  input: CompileGenerationContextInput,
): CompiledGenerationContext {
  const promptParts = [stripEmbeddedImageData(input.prompt).trim()].filter(Boolean);
  const brandPrompt = stripEmbeddedImageData(
    input.brandContext?.agentSummary.promptPrefix ?? "",
  ).trim();
  const applyMoodboardReferences = input.applyMoodboardReferences !== false;
  const moodboardSummary = stripEmbeddedImageData(
    input.moodboardContext?.styleSummary ?? "",
  ).trim();
  const moodboardPrompt = buildMoodboardPrompt({
    moodboardContext: input.moodboardContext,
    moodboardSummary,
    useReferenceImages:
      applyMoodboardReferences && (input.moodboardContext?.referenceImages.length ?? 0) > 0,
  });

  if (brandPrompt && !promptParts.includes(brandPrompt)) {
    promptParts.push(brandPrompt);
  }
  const fontPrompt = buildBrandFontPrompt(input.brandContext?.typography ?? {});
  if (fontPrompt && !brandPrompt.includes(fontPrompt)) {
    promptParts.push(fontPrompt);
  }
  if (moodboardPrompt) {
    promptParts.push(moodboardPrompt);
  }

  if (input.visibleCopy) {
    promptParts.push(
      "Treat the preceding description as visual direction only. Preserve requested existing reference lettering. " +
        (input.visibleCopy.length
          ? `Add only these exact lines of lettering, in order: ${JSON.stringify(input.visibleCopy)}`
          : "Add no new lettering."),
    );
  }

  const negativePromptParts = [
    stripEmbeddedImageData(input.negativePrompt ?? "").trim(),
    stripEmbeddedImageData(input.brandContext?.agentSummary.negativePrompt ?? "").trim(),
  ].filter(Boolean);

  const existingReferences = input.referenceImages ?? [];
  const brandReferences = getBrandReferenceImages(input.brandContext);
  const moodboardReferences = applyMoodboardReferences
    ? (input.moodboardContext?.referenceImages ?? [])
    : [];
  const compiledReferences: string[] = [];
  const appliedMoodboardReferences: string[] = [];

  for (const reference of [...existingReferences, ...brandReferences]) {
    if (compiledReferences.length >= input.referenceLimit) break;
    if (!reference || compiledReferences.includes(reference)) continue;
    compiledReferences.push(reference);
  }

  for (const reference of moodboardReferences) {
    if (compiledReferences.length >= input.referenceLimit) break;
    if (!reference || compiledReferences.includes(reference)) continue;
    compiledReferences.push(reference);
    appliedMoodboardReferences.push(reference);
  }

  const metadata: GenerationTaskMetadata | undefined = input.moodboardContext
    ? {
        moodboard: {
          id: input.moodboardContext.id,
          name: input.moodboardContext.name,
          styleSummary: moodboardSummary,
          sourceReferenceImages: input.moodboardContext.referenceImages,
          appliedReferenceImages: appliedMoodboardReferences,
          truncated:
            appliedMoodboardReferences.length < input.moodboardContext.referenceImages.length,
        },
      }
    : undefined;

  return {
    prompt: input.model?.startsWith("midjourney-")
      ? compileMidjourneyPrompt(promptParts)
      : promptParts.join("\n\n"),
    negativePrompt: negativePromptParts.length > 0 ? negativePromptParts.join("\n\n") : undefined,
    referenceImages: compiledReferences.length > 0 ? compiledReferences : undefined,
    metadata,
  };
}

function compileMidjourneyPrompt(parts: string[]): string {
  const prose: string[] = [];
  const parameters: string[] = [];
  for (const part of parts) {
    const lines = part
      .replace(/--style\s+raw(?=\s|$)/gi, "--style raw")
      .split("\n")
      .map((line) => {
        const firstParameter = /(?:^|\s)--[a-z][\w-]*(?=\s|$)/i.exec(line);
        if (!firstParameter) return line;
        const start = firstParameter.index + (firstParameter[0].startsWith("--") ? 0 : 1);
        parameters.push(line.slice(start).trim());
        return line.slice(0, start).trimEnd();
      });
    const text = lines.join("\n").trim();
    if (text) prose.push(text);
  }
  const prompt = prose.join("\n\n");
  return parameters.length ? `${prompt}${prompt ? " " : ""}${parameters.join(" ")}` : prompt;
}

function getBrandReferenceImages(brandContext: BrandContext | undefined): string[] {
  if (!brandContext) return [];
  return brandContext.references
    .filter((reference) => reference.useAsGenerationReference)
    .map((reference) => reference.url)
    .filter(Boolean);
}

function buildMoodboardPrompt(input: {
  moodboardContext?: MoodboardContext | null;
  moodboardSummary: string;
  useReferenceImages: boolean;
}): string | null {
  if (!input.moodboardContext) return null;

  const name = stripEmbeddedImageData(input.moodboardContext.name).trim();
  const lines = [
    name ? `Selected moodboard: ${name}` : "Selected moodboard",
    input.useReferenceImages
      ? "Use the selected moodboard reference image(s) as the primary visual style reference."
      : "Use the selected moodboard as the primary visual style direction.",
    "Match its overall color palette, lighting, contrast, atmosphere, texture, and composition mood while preserving the user's requested subject and scene.",
    "Do not copy specific objects or scene layout from the moodboard unless the user explicitly asks for them.",
  ];

  if (input.moodboardSummary) {
    lines.push(`Moodboard visual direction: ${input.moodboardSummary}`);
  }

  return lines.join("\n");
}

export function stripEmbeddedImageData(value: string) {
  return value.replace(/data:[^\s"'<>)]*;base64,[A-Za-z0-9+/=]+/gi, "[image reference]");
}
