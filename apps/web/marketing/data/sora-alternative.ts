import {
  quoteVideoMicroUsd,
  type VideoAspectRatio,
  type VideoModel,
  type VideoResolution,
} from "@repo/shared";
import { toLegacyCreditUnits } from "../lib/legacy-credit-units";
import { grokImagineVideoProof } from "./grok-imagine-video";
import { minimaxH3Proof } from "./minimax-h3";
import { modelProfileExamples } from "./model-profiles/examples";
import { modelPageRoutes } from "./model-routes";
import { seedanceComparisons } from "./seedance-comparison";

export const soraAlternativeRoute = "/sora-alternative";

/**
 * Audio follows `apps/api/src/lib/apimart-video-request.ts`.
 * requested: the adapter sets `audio` or `generate_audio`.
 * not-requested: the adapter sends no audio field.
 * native-on-proof: the published Berryon clip has audio, and the adapter still sends no audio field.
 */
export const soraAlternativeAudioKinds = ["requested", "not-requested", "native-on-proof"] as const;
export type SoraAlternativeAudio = (typeof soraAlternativeAudioKinds)[number];

const volleyball = seedanceComparisons[0];

export const soraAlternativePrompt = volleyball.prompt;

export const soraAlternativeGenerator = {
  modelId: "seedance-2.5",
  duration: volleyball.duration,
  aspectRatio: volleyball.aspectRatio,
  resolution: volleyball.resolution,
} as const satisfies {
  modelId: VideoModel;
  duration: number;
  aspectRatio: VideoAspectRatio;
  resolution: VideoResolution;
};

export const soraAlternativeSamePrompt = {
  id: volleyball.id,
  duration: volleyball.duration,
  aspectRatio: volleyball.aspectRatio,
  resolution: volleyball.resolution,
  generatedOn: "2026-09-16",
  clips: [
    {
      modelId: "seedance-2.0" as const,
      src: volleyball.videos[0].src,
      poster: volleyball.videos[0].poster,
    },
    {
      modelId: "seedance-2.5" as const,
      src: volleyball.videos[1].src,
      poster: volleyball.videos[1].poster,
    },
  ],
};

type BrandStudy = {
  id: "veo-coast" | "grok-mug" | "minimax-sign";
  modelId: VideoModel;
  src: string;
  poster?: string;
  duration?: number;
  resolution?: string;
};

function exampleClip(id: string, modelId: VideoModel, studyId: BrandStudy["id"]): BrandStudy {
  const example = modelProfileExamples.find((item) => item.id === id);
  if (!example?.src) throw new Error(`Missing Sora alternative study: ${id}`);
  return {
    id: studyId,
    modelId,
    src: example.src,
    poster: example.poster,
    duration: example.duration,
    resolution: example.resolution,
  };
}

/** Separate briefs. Each was prompted to show readable berryon.ai. Not the volleyball prompt. */
export const soraAlternativeBrandStudies: readonly BrandStudy[] = [
  exampleClip("veo-3-1-coast-drone", "veo-3.1-generate-preview", "veo-coast"),
  {
    id: "grok-mug",
    modelId: grokImagineVideoProof.modelId,
    src: grokImagineVideoProof.src,
    duration: grokImagineVideoProof.duration,
    resolution: grokImagineVideoProof.resolution,
  },
  {
    id: "minimax-sign",
    modelId: minimaxH3Proof.modelId,
    src: minimaxH3Proof.src,
    duration: minimaxH3Proof.duration,
    resolution: minimaxH3Proof.resolution,
  },
];

type ModelRow = {
  modelId: VideoModel;
  audio: SoraAlternativeAudio;
  quote: { duration: number; resolution?: VideoResolution };
};

export const soraAlternativeModels = [
  {
    modelId: "seedance-2.5",
    audio: "requested",
    quote: { duration: 15, resolution: "720p" },
  },
  {
    modelId: "seedance-2.0",
    audio: "requested",
    quote: { duration: 15, resolution: "720p" },
  },
  {
    modelId: "kling-v3-pro",
    audio: "not-requested",
    quote: { duration: 15 },
  },
  {
    modelId: "veo-3.1-generate-preview",
    audio: "not-requested",
    quote: { duration: 8 },
  },
  {
    modelId: "grok-imagine-video-1.5",
    audio: "native-on-proof",
    quote: { duration: 6, resolution: "720p" },
  },
  {
    modelId: "minimax-h3",
    audio: "native-on-proof",
    quote: { duration: 6, resolution: "2k" },
  },
] as const satisfies readonly ModelRow[];

export const soraAlternativeGeneratorModelIds = soraAlternativeModels.map((model) => model.modelId);

export const soraAlternativeSampleQuote = toLegacyCreditUnits(
  quoteVideoMicroUsd({
    modelId: soraAlternativeGenerator.modelId,
    duration: soraAlternativeGenerator.duration,
    resolution: soraAlternativeGenerator.resolution,
  }).microUsd,
);

export function getSoraAlternativeModelFacts() {
  return soraAlternativeModels.map((model) => ({
    ...model,
    credits: toLegacyCreditUnits(
      quoteVideoMicroUsd({
        modelId: model.modelId,
        duration: model.quote.duration,
        resolution: "resolution" in model.quote ? model.quote.resolution : undefined,
      }).microUsd,
    ),
    page: modelPageRoutes[model.modelId],
  }));
}

export const soraAlternativeSources = [
  {
    href: "https://developers.openai.com/api/docs/deprecations",
    id: "deprecations",
  },
  {
    href: "https://developers.openai.com/api/docs/guides/video-generation",
    id: "videos-guide",
  },
  {
    href: "https://help.openai.com/en/articles/20001152-what-to-know-about-the-sora-discontinuation",
    id: "help",
  },
] as const;
