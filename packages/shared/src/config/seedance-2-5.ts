import type { VideoAspectRatio, VideoResolution } from "../schemas/ai-image";
import { usdToMicroUsd } from "./billing";

export const SEEDANCE_2_5_MODEL_IDS = ["seedance-2.5", "seedance-2-5-flash"] as const;

export type Seedance25ModelId = (typeof SEEDANCE_2_5_MODEL_IDS)[number];
export type Seedance25PricingProfileId = "video-seedance-2-5" | "video-seedance-2-5-flash";
export type Seedance25VideoWorkflowAdapter = "apimart";

export const SEEDANCE_2_5_DURATIONS: readonly number[] = Array.from(
  { length: 27 },
  (_, index) => index + 4,
);

export interface Seedance25ModelDefinition {
  readonly id: Seedance25ModelId;
  readonly name: string;
  readonly provider: "apimart";
  readonly capabilities: {
    readonly supportedDurations: readonly number[];
    readonly supportedAspectRatios: readonly VideoAspectRatio[];
    readonly supportedResolutions: readonly VideoResolution[];
    readonly supportsAudio: boolean;
    readonly maxReferenceImages: number;
  };
  readonly apimart: {
    readonly model: string;
    readonly aspectRatioField: "size";
    readonly autoAspectRatioValue?: "adaptive";
    readonly audioField: "generate_audio";
    readonly defaultResolution: VideoResolution;
  };
  readonly workflow: {
    readonly videoGenerateAdapter: Seedance25VideoWorkflowAdapter | null;
  };
  readonly pricing: {
    readonly profileId: Seedance25PricingProfileId;
    readonly baseResolution: VideoResolution;
    readonly usdPerSecondByResolution: Partial<Record<VideoResolution, number>>;
    readonly rateResolutionAliases?: Partial<Record<VideoResolution, VideoResolution>>;
  };
}

export interface Seedance25PricingProfileData {
  readonly id: Seedance25PricingProfileId;
  readonly baseMicroUsd: number;
  readonly resolutionDurationMicroUsdMatrix: Partial<
    Record<VideoResolution, Record<number, number>>
  >;
}

export const SEEDANCE_2_5_MODELS: Readonly<Record<Seedance25ModelId, Seedance25ModelDefinition>> = {
  "seedance-2.5": {
    id: "seedance-2.5",
    name: "Seedance 2.5",
    provider: "apimart",
    capabilities: {
      supportedDurations: SEEDANCE_2_5_DURATIONS,
      supportedAspectRatios: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
      supportedResolutions: ["480p", "720p", "1080p"],
      supportsAudio: true,
      maxReferenceImages: 0,
    },
    apimart: {
      model: "seedance-2.5",
      aspectRatioField: "size",
      audioField: "generate_audio",
      defaultResolution: "720p",
    },
    workflow: {
      videoGenerateAdapter: "apimart",
    },
    pricing: {
      profileId: "video-seedance-2-5",
      baseResolution: "720p",
      usdPerSecondByResolution: {
        "480p": 0.1201,
        "720p": 0.27,
        "1080p": 0.66825,
      },
      rateResolutionAliases: {
        "768p": "720p",
        "2k": "1080p",
      },
    },
  },
  "seedance-2-5-flash": {
    id: "seedance-2-5-flash",
    name: "Seedance 2.5 Flash",
    provider: "apimart",
    capabilities: {
      supportedDurations: SEEDANCE_2_5_DURATIONS,
      supportedAspectRatios: ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
      supportedResolutions: ["480p", "720p"],
      supportsAudio: true,
      maxReferenceImages: 0,
    },
    apimart: {
      model: "seedance-2-5-flash",
      aspectRatioField: "size",
      autoAspectRatioValue: "adaptive",
      audioField: "generate_audio",
      defaultResolution: "720p",
    },
    workflow: {
      videoGenerateAdapter: "apimart",
    },
    pricing: {
      profileId: "video-seedance-2-5-flash",
      baseResolution: "720p",
      usdPerSecondByResolution: {
        "480p": 0.06312,
        "720p": 0.14192,
      },
    },
  },
};

export function selectExplicitWorkflowVideoModels(
  models: readonly Seedance25ModelDefinition[],
  adapter: Seedance25VideoWorkflowAdapter,
): Seedance25ModelId[] {
  return models
    .filter((model) => model.workflow.videoGenerateAdapter === adapter)
    .map((model) => model.id);
}

export const SEEDANCE_2_5_WORKFLOW_VIDEO_MODELS: readonly Seedance25ModelId[] =
  selectExplicitWorkflowVideoModels(
    SEEDANCE_2_5_MODEL_IDS.map((id) => SEEDANCE_2_5_MODELS[id]),
    "apimart",
  );

export function buildSeedance25PricingProfileData(
  modelId: Seedance25ModelId,
): Seedance25PricingProfileData {
  const model = SEEDANCE_2_5_MODELS[modelId];
  const baseUsdPerSecond = model.pricing.usdPerSecondByResolution[model.pricing.baseResolution];
  if (baseUsdPerSecond === undefined) {
    throw new Error(`Missing base price for ${modelId} at ${model.pricing.baseResolution}`);
  }
  const resolutionDurationMicroUsdMatrix: Partial<Record<VideoResolution, Record<number, number>>> =
    {};
  for (const resolution of model.capabilities.supportedResolutions) {
    const usdPerSecond = model.pricing.usdPerSecondByResolution[resolution];
    if (usdPerSecond === undefined) {
      throw new Error(`Missing price for ${modelId} at ${resolution}`);
    }
    const perSecondMicroUsd = usdToMicroUsd(usdPerSecond);
    const durationMatrix: Record<number, number> = {};
    for (const duration of model.capabilities.supportedDurations) {
      durationMatrix[duration] = perSecondMicroUsd * duration;
    }
    resolutionDurationMicroUsdMatrix[resolution] = durationMatrix;
  }
  return {
    id: model.pricing.profileId,
    baseMicroUsd: usdToMicroUsd(baseUsdPerSecond),
    resolutionDurationMicroUsdMatrix,
  };
}

const resolutionRateSources: Partial<
  Record<Seedance25PricingProfileId, Partial<Record<VideoResolution, VideoResolution>>>
> = {};
for (const modelId of SEEDANCE_2_5_MODEL_IDS) {
  const pricing = SEEDANCE_2_5_MODELS[modelId].pricing;
  if (pricing.rateResolutionAliases) {
    resolutionRateSources[pricing.profileId] = pricing.rateResolutionAliases;
  }
}

export const SEEDANCE_2_5_RESOLUTION_RATE_SOURCES = resolutionRateSources;
