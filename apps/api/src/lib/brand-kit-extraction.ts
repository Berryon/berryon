import type { BrandKitExtraction, BrandManualParseResponse } from "@repo/shared";
import { z } from "zod";

export type OutputLocale = "zh-CN" | "en";

export type EvidenceBlock = {
  id: string;
  pageNumber: number;
  label: string;
  order: number;
  text: string;
  bbox?: [number, number, number, number];
};

export type RecognizedPage = {
  pageNumber: number;
  text: string;
  blocks: EvidenceBlock[];
};

export type ColorCandidate = {
  id: string;
  evidenceId: string;
  pageNumber: number;
  hex: string;
  rawValue: string;
};

export type ExtractionInput = {
  evidenceBlocks: EvidenceBlock[];
  colorCandidates: ColorCandidate[];
};

type BrandColor = BrandKitExtraction["primaryColors"][number];
export type BrandKitParseResult = BrandManualParseResponse;

const colorSelectionSchema = z
  .object({
    candidateId: z.string(),
    name: z.string(),
  })
  .strict();

const guidelineSelectionSchema = z
  .object({
    text: z.string().min(1).max(300),
    evidenceIds: z.array(z.string()).min(1).max(8),
  })
  .strict();

export const brandKitSelectionSchema = z
  .object({
    brandName: z
      .object({
        value: z.string(),
        evidenceId: z.string(),
      })
      .strict(),
    primaryColors: z.array(colorSelectionSchema).max(20),
    supportingColors: z.array(colorSelectionSchema).max(20),
    preferredGuidelines: z.array(guidelineSelectionSchema).max(8),
    avoidGuidelines: z.array(guidelineSelectionSchema).max(8),
  })
  .strict();

export type BrandKitSelection = z.infer<typeof brandKitSelectionSchema>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizedEvidence(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, "")
    .trim();
}

export function cleanRecognizedText(value: string): string {
  return value
    .split("\n")
    .filter((line) => !/(.)\1{63,}/u.test(line))
    .join("\n")
    .trim();
}

function parseBbox(value: unknown): [number, number, number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 4 || value.some((item) => !Number.isFinite(item))) {
    return undefined;
  }
  return value as [number, number, number, number];
}

function paddleBlocks(pageNumber: number, prunedResult: unknown): EvidenceBlock[] {
  if (!isRecord(prunedResult) || !Array.isArray(prunedResult.parsing_res_list)) return [];

  return prunedResult.parsing_res_list.flatMap((value, index) => {
    if (!isRecord(value) || typeof value.block_content !== "string") return [];
    const text = cleanRecognizedText(value.block_content);
    if (!text) return [];
    const blockId =
      typeof value.block_id === "number" || typeof value.block_id === "string"
        ? value.block_id
        : index + 1;
    return [
      {
        id: `p${pageNumber}:b${blockId}`,
        pageNumber,
        label: typeof value.block_label === "string" ? value.block_label : "unknown",
        order: typeof value.block_order === "number" ? value.block_order : index + 1,
        text,
        bbox: parseBbox(value.block_bbox),
      },
    ];
  });
}

function markdownBlocks(pageNumber: number, markdownText: string): EvidenceBlock[] {
  return cleanRecognizedText(markdownText)
    .split(/\n+/)
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text, index) => ({
      id: `p${pageNumber}:m${index + 1}`,
      pageNumber,
      label: "markdown",
      order: index + 1,
      text,
    }));
}

export function createRecognizedPage(
  pageNumber: number,
  markdownText: string,
  prunedResult?: unknown,
): RecognizedPage {
  const text = cleanRecognizedText(markdownText);
  const blocks = paddleBlocks(pageNumber, prunedResult);
  return {
    pageNumber,
    text,
    blocks: blocks.length > 0 ? blocks : markdownBlocks(pageNumber, text),
  };
}

function explicitColorValues(source: string): Array<{ hex: string; rawValue: string }> {
  const values = new Map<string, string>();
  const hexPattern = /(?:#\s*|(?:HEX|十六进制)\s*[:：=]?\s*#?\s*)([0-9a-f]{6})\b/gi;
  for (const match of source.matchAll(hexPattern)) {
    const hex = `#${match[1].toUpperCase()}`;
    if (!values.has(hex)) values.set(hex, match[0].trim());
  }

  const rgbPattern =
    /R\s*[:：=]?\s*(\d{1,3})\D{0,16}G\s*[:：=]?\s*(\d{1,3})\D{0,16}B\s*[:：=]?\s*(\d{1,3})/gi;
  for (const match of source.matchAll(rgbPattern)) {
    const rgb = match.slice(1).map(Number);
    if (rgb.some((value) => value > 255)) continue;
    const hex = `#${rgb
      .map((value) => value.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()}`;
    if (!values.has(hex)) values.set(hex, match[0].trim());
  }

  return [...values].map(([hex, rawValue]) => ({ hex, rawValue }));
}

export function prepareExtractionInput(pages: RecognizedPage[]): ExtractionInput {
  const evidenceBlocks = pages.flatMap((page) => page.blocks);
  const colorCandidates = evidenceBlocks.flatMap((block) =>
    explicitColorValues(block.text).map((value, index) => ({
      id: `${block.id}:c${index + 1}`,
      evidenceId: block.id,
      pageNumber: block.pageNumber,
      hex: value.hex,
      rawValue: value.rawValue,
    })),
  );
  return { evidenceBlocks, colorCandidates };
}

function exactBrandName(input: ExtractionInput, selection: BrandKitSelection): string | null {
  const value = selection.brandName.value.trim();
  const block = input.evidenceBlocks.find(
    (candidate) => candidate.id === selection.brandName.evidenceId,
  );
  if (!value || !block) return null;
  return normalizedEvidence(block.text).includes(normalizedEvidence(value)) ? value : null;
}

function explicitBrandName(input: ExtractionInput): string | null {
  for (const block of input.evidenceBlocks) {
    const quoted = block.text.match(/[「“"]([^」”"\n]{2,60})[」”"]\s*(?:品牌名|brand name)/iu);
    if (quoted) return quoted[1].trim();
    const labeled = block.text.match(/(?:品牌名|brand name)\s*[:：]\s*([^\n]{2,60})/iu);
    if (labeled) return labeled[1].trim();
  }
  return null;
}

function selectedColors(
  selections: BrandKitSelection["primaryColors"],
  input: ExtractionInput,
  warnings: string[],
): BrandColor[] {
  const candidates = new Map(input.colorCandidates.map((candidate) => [candidate.id, candidate]));
  const evidence = new Map(input.evidenceBlocks.map((block) => [block.id, block]));
  const colors = new Map<string, BrandColor>();

  for (const selection of selections) {
    if (!selection.candidateId.trim()) continue;
    const candidate = candidates.get(selection.candidateId);
    if (!candidate) {
      warnings.push(`Unknown color candidate: ${selection.candidateId}`);
      continue;
    }
    const name = selection.name.trim();
    const block = evidence.get(candidate.evidenceId);
    const rawLine = block?.text
      .split("\n")
      .findIndex((line) =>
        normalizedEvidence(line).includes(normalizedEvidence(candidate.rawValue)),
      );
    const nearbyText =
      block && block.label !== "table" && rawLine !== undefined && rawLine >= 0
        ? block.text
            .split("\n")
            .slice(Math.max(0, rawLine - 3), rawLine + 1)
            .join("\n")
        : "";
    const groundedName =
      name && normalizedEvidence(nearbyText).includes(normalizedEvidence(name)) ? name : undefined;
    colors.set(
      candidate.hex,
      groundedName
        ? { hex: candidate.hex, name: groundedName }
        : {
            hex: candidate.hex,
          },
    );
  }

  return [...colors.values()];
}

function selectedGuidelines(
  selections: BrandKitSelection["preferredGuidelines"],
  input: ExtractionInput,
  warnings: string[],
): string[] {
  const evidenceIds = new Set(input.evidenceBlocks.map((block) => block.id));
  return selections.flatMap((selection) => {
    const unknown = selection.evidenceIds.find((id) => !evidenceIds.has(id));
    if (unknown) {
      warnings.push(`Unknown guideline evidence: ${unknown}`);
      return [];
    }
    return [selection.text.trim()];
  });
}

function guidelineText(preferred: string[], avoid: string[], locale: OutputLocale): string {
  const headings =
    locale === "zh-CN"
      ? { preferred: "品牌方向：", avoid: "避免：" }
      : { preferred: "Preferred:", avoid: "Avoid:" };
  const sections = [
    preferred.length > 0
      ? `${headings.preferred}\n${preferred.map((item) => `- ${item}`).join("\n")}`
      : "",
    avoid.length > 0 ? `${headings.avoid}\n${avoid.map((item) => `- ${item}`).join("\n")}` : "",
  ].filter(Boolean);
  return sections.join("\n\n");
}

export function parseBrandKitSelection(
  rawSelection: unknown,
  input: ExtractionInput,
  locale: OutputLocale,
): BrandKitParseResult {
  const selection = brandKitSelectionSchema.parse(rawSelection);
  const warnings: string[] = [];
  const selectedBrandName = exactBrandName(input, selection);
  if (selection.brandName.value.trim() && !selectedBrandName) {
    warnings.push("Brand name was not grounded in its evidence block");
  }
  const primaryColors = selectedColors(selection.primaryColors, input, warnings);
  const primaryHex = new Set(primaryColors.map((color) => color.hex));
  const supportingColors = selectedColors(selection.supportingColors, input, warnings).filter(
    (color) => !primaryHex.has(color.hex),
  );
  const preferred = selectedGuidelines(selection.preferredGuidelines, input, warnings);
  const avoid = selectedGuidelines(selection.avoidGuidelines, input, warnings);
  const guidelines = guidelineText(preferred, avoid, locale);
  if (Array.from(guidelines).length > 2_000) {
    throw new Error("MiniMax returned guidelineText over 2,000 characters");
  }

  return {
    brandKit: {
      brandName: selectedBrandName ?? explicitBrandName(input),
      primaryColors,
      supportingColors,
      guidelineText: guidelines,
    },
    warnings,
  };
}
