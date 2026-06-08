import type { BrandContext, GenerationTaskMetadata, MoodboardContext } from "@repo/shared";

interface CompileGenerationContextInput {
  prompt: string;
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
  const moodboardSummary = stripEmbeddedImageData(
    input.moodboardContext?.styleSummary ?? "",
  ).trim();

  if (brandPrompt && !promptParts.includes(brandPrompt)) {
    promptParts.push(brandPrompt);
  }
  if (moodboardSummary) {
    promptParts.push(`Moodboard visual direction: ${moodboardSummary}`);
  }

  const negativePromptParts = [
    stripEmbeddedImageData(input.negativePrompt ?? "").trim(),
    stripEmbeddedImageData(input.brandContext?.agentSummary.negativePrompt ?? "").trim(),
  ].filter(Boolean);

  const existingReferences = input.referenceImages ?? [];
  const brandReferences = getBrandReferenceImages(input.brandContext);
  const moodboardReferences =
    input.applyMoodboardReferences === false ? [] : (input.moodboardContext?.referenceImages ?? []);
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
    prompt: promptParts.join("\n\n"),
    negativePrompt: negativePromptParts.length > 0 ? negativePromptParts.join("\n\n") : undefined,
    referenceImages: compiledReferences.length > 0 ? compiledReferences : undefined,
    metadata,
  };
}

function getBrandReferenceImages(brandContext: BrandContext | undefined): string[] {
  if (!brandContext) return [];
  return brandContext.references
    .filter((reference) => reference.useAsGenerationReference)
    .map((reference) => reference.url)
    .filter(Boolean);
}

function stripEmbeddedImageData(value: string) {
  return value.replace(/data:[^\s"'<>)]*;base64,[A-Za-z0-9+/=]+/gi, "[image reference]");
}
