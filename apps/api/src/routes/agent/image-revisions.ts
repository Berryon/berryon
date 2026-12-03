import type { AgentContextInput } from "@repo/shared";

export type RevisionFormat = "square" | "portrait" | "landscape" | "unknown";
export type RevisionInput = {
  id: string;
  url: string;
  round: number;
  outputIndex: number;
  editBaseUrl?: string | null;
  referenceImages?: string[] | null;
  supersedes?: string[] | null;
  width?: number | null;
  height?: number | null;
  requestedAspect?: string | null;
};

export interface ImageRevision {
  round: number;
  outputIndex: number;
  format: RevisionFormat;
  alias: string;
  aspectRatio?: string;
  sourceRound?: number;
  head: boolean;
  family: string;
}

function imageFraming(item: RevisionInput) {
  let width = item.width;
  let height = item.height;
  if (!width || !height) {
    const [w, h] = (item.requestedAspect ?? "").split(":").map(Number);
    width = w;
    height = h;
  }
  if (!Number.isFinite(width) || !Number.isFinite(height) || !(width > 0 && height > 0))
    return { format: "unknown" as const };
  const ratio = width / height;
  let format: RevisionFormat = "square";
  if (ratio < 0.99) format = "portrait";
  if (ratio > 1.01) format = "landscape";
  let divisor = width;
  let remainder = height;
  while (remainder) [divisor, remainder] = [remainder, divisor % remainder];
  return { format, ratio, aspectRatio: `${width / divisor}:${height / divisor}` };
}

/** Input order is conversation round then task creation and output index. */
export function deriveImageRevisions(inputs: RevisionInput[], canvas: AgentContextInput) {
  const urlsByShape = new Map(canvas.shapes.map((shape) => [shape.id, shape.props?.assetUrl]));
  const revisions = new Map<string, ImageRevision>();
  const ratios = new Map<string, number>();
  for (const item of inputs) {
    // Older tasks have only shape provenance. A provider reference on its own can be a style sample.
    let parentUrl = item.editBaseUrl;
    if (!parentUrl && item.supersedes?.length === 1) {
      const shapeUrl = urlsByShape.get(item.supersedes[0]);
      const references = item.referenceImages ?? [];
      if (typeof shapeUrl === "string" && (!references.length || references.includes(shapeUrl)))
        parentUrl = shapeUrl;
      else if (references.length === 1) parentUrl = references[0];
    }
    const parent = parentUrl ? revisions.get(parentUrl) : undefined;
    const parentRatio = parentUrl && ratios.get(parentUrl);
    const { format, aspectRatio, ratio } = imageFraming(item);
    if (ratio) ratios.set(item.url, ratio);
    if (parent && parentRatio && ratio && Math.abs(ratio / parentRatio - 1) < 0.01)
      parent.head = false;
    revisions.set(item.url, {
      round: item.round,
      outputIndex: item.outputIndex,
      format,
      head: true,
      alias: `R${item.round} of ${format}`,
      ...(aspectRatio && { aspectRatio }),
      family: parent?.family ?? item.id,
      ...(parent && { sourceRound: parent.round }),
    });
  }
  return revisions;
}

const ordinals = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
];
function ordinal(word: string) {
  if (/^\d+$/.test(word)) return Number(word);
  const index = ordinals.indexOf(word.toLowerCase());
  if (index >= 0) return index + 1;
  const digits = "零一二三四五六七八九";
  if (word.includes("十")) {
    const [tens, units] = word.split("十");
    return (tens ? digits.indexOf(tens) : 1) * 10 + digits.indexOf(units || "零");
  }
  return digits.indexOf(word);
}

/** Round labels only prioritize catalog entries. A mention does not assign an editing role. */
export function revisionMentions(message: string) {
  const pattern =
    /\b(?:r|v|round\s*|version\s*|draft\s*)(\d+)\b|\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+(?:draft|version|round|image)\b|第\s*([一二三四五六七八九十\d]+)\s*[稿版张轮]/giu;
  return Array.from(message.matchAll(pattern), (match) => ({
    round: ordinal(match[1] ?? match[2] ?? match[3]),
  }));
}

export function uniqueLiveHead<T extends { revision: ImageRevision; live: boolean }>(choices: T[]) {
  const heads = choices.filter((choice) => choice.live && choice.revision.head);
  return heads.length === 1 ? heads[0] : undefined;
}
