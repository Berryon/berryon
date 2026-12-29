import { isMediaCdnHost, type MarketingToolHistory } from "@repo/shared";
import { quietApi, unwrap } from "@/lib/api";
import { billingEnabled } from "@/lib/billing-display";
import type { MarketingToolTaskSummary } from "@/site/lib/marketing-tools-api";
import { studioExtension } from "./studio-extension";

export type StudioCanvasTarget = "design" | "video";

export interface StudioMediaFact {
  width: number;
  height: number;
  fileSize: number;
  mimeType: string;
}

export interface StudioTimedMedia {
  url: string;
  durationSeconds: number;
}

export interface StudioTemplateInput {
  images: Record<string, string>;
  values: Record<string, string | boolean>;
}

export interface StudioImageGeneration {
  kind: "image";
  remixable: boolean;
  prompt: string | null;
  aspectRatio: string | null;
  imageSize: string | null;
  quality: string | null;
  numberOfImages: number | null;
  width: number | null;
  height: number | null;
  background: string | null;
  midjourneyOptions: { hd?: boolean; raw?: boolean; referenceStrength?: number } | null;
  longImage: { skill: string; length?: string; webpageRoles?: string[] } | null;
  referenceImages: string[];
  missingReferences: number;
}

export interface StudioVideoGeneration {
  kind: "video";
  remixable: boolean;
  prompt: string | null;
  aspectRatio: string | null;
  duration: number | null;
  resolution: string | null;
  generateAudio: boolean | null;
  inputMode: string | null;
  startImage: string | null;
  endImage: string | null;
  referenceImages: string[];
  referenceVideos: StudioTimedMedia[];
  referenceAudios: StudioTimedMedia[];
  missingReferences: number;
}

export interface StudioTemplateGeneration {
  kind: "template";
  aspectRatio: string | null;
  duration: number | null;
  resolution: string | null;
  generateAudio: boolean | null;
  input: StudioTemplateInput | null;
}

export type StudioGeneration =
  | StudioImageGeneration
  | StudioVideoGeneration
  | StudioTemplateGeneration
  | { kind: "template-stage" }
  | { kind: "upscale"; sourceImage: string | null; factor: 2 | 4 | null };

export type StudioTask = MarketingToolTaskSummary & {
  generation?: StudioGeneration | null;
};

export interface StudioHistoryPage {
  tasks: StudioTask[];
  nextCursor: { createdAt: string; id: string } | null;
  mediaFacts: Record<string, StudioMediaFact>;
}

export function getStudioTaskPrompt({ generation }: StudioTask): string {
  return generation?.kind === "image" || generation?.kind === "video"
    ? (generation.prompt ?? "").replace(/\s+/g, " ").trim()
    : "";
}

export function isReusableBerryonMediaUrl(url: string, selfHosted = !billingEnabled): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const trustedOrigin = selfHosted
    ? parsed.protocol === "https:" || parsed.protocol === "http:"
    : parsed.protocol === "https:" && isMediaCdnHost(parsed.hostname);
  return trustedOrigin && parsed.pathname.length > 1 && !parsed.search && !parsed.hash;
}

export function getStudioHistoryPage(
  input: MarketingToolHistory,
  options: { headers: Record<string, string>; init: RequestInit },
): Promise<StudioHistoryPage> {
  if (studioExtension?.loadHistoryPage) return studioExtension.loadHistoryPage(input, options);
  return unwrap(quietApi.api["marketing-tools"].history.$post({ json: input }, options));
}
