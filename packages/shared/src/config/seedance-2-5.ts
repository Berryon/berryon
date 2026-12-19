import type { VideoAspectRatio, VideoResolution } from "../schemas/ai-image";
import { usdToMicroUsd } from "./billing";

export const SEEDANCE_2_5_DURATIONS: readonly number[] = Array.from(
  { length: 27 },
  (_, index) => index + 4,
);

export type Seedance25VideoWorkflowAdapter = "apimart";

interface Seedance25ModelDefinition<ProfileId extends string = string> {
  readonly id: string;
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
    readonly profileId: ProfileId;
    readonly baseResolution: VideoResolution;
    readonly usdPerSecondByResolution: Partial<Record<VideoResolution, number>>;
    readonly rateResolutionAliases?: Partial<Record<VideoResolution, VideoResolution>>;
  };
}

export const SEEDANCE_2_5_MODEL_DEFINITIONS = [
  {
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
  {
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
] as const satisfies readonly Seedance25ModelDefinition[];

type Seedance25Definition = (typeof SEEDANCE_2_5_MODEL_DEFINITIONS)[number];

export type Seedance25ModelId = Seedance25Definition["id"];
export type Seedance25PricingProfileId = Seedance25Definition["pricing"]["profileId"];

function mapRecord<Item, Key extends PropertyKey, Value>(
  items: readonly Item[],
  toEntry: (item: Item) => readonly [Key, Value],
): Record<Key, Value> {
  return Object.fromEntries(items.map(toEntry)) as Record<Key, Value>;
}

export const SEEDANCE_2_5_MODEL_IDS: readonly Seedance25ModelId[] =
  SEEDANCE_2_5_MODEL_DEFINITIONS.map((model) => model.id);

export const SEEDANCE_2_5_MODELS: Readonly<
  Record<Seedance25ModelId, Seedance25ModelDefinition<Seedance25PricingProfileId>>
> = mapRecord(SEEDANCE_2_5_MODEL_DEFINITIONS, (model) => [model.id, model] as const);

export const SEEDANCE_2_5_APIMART_MODEL_CONFIGS: Readonly<
  Record<Seedance25ModelId, Seedance25ModelDefinition["apimart"]>
> = mapRecord(SEEDANCE_2_5_MODEL_DEFINITIONS, (model) => [model.id, model.apimart] as const);

export const SEEDANCE_2_5_PRICING_BINDINGS: Readonly<
  Record<Seedance25ModelId, { readonly profileId: Seedance25PricingProfileId }>
> = mapRecord(
  SEEDANCE_2_5_MODEL_DEFINITIONS,
  (model) => [model.id, { profileId: model.pricing.profileId }] as const,
);

export function selectExplicitWorkflowVideoModels<
  Model extends {
    readonly id: string;
    readonly workflow: { readonly videoGenerateAdapter: Seedance25VideoWorkflowAdapter | null };
  },
>(models: readonly Model[], adapter: Seedance25VideoWorkflowAdapter): Model["id"][] {
  return models
    .filter((model) => model.workflow.videoGenerateAdapter === adapter)
    .map((model) => model.id);
}

export const SEEDANCE_2_5_WORKFLOW_VIDEO_MODELS: readonly Seedance25ModelId[] =
  selectExplicitWorkflowVideoModels(SEEDANCE_2_5_MODEL_DEFINITIONS, "apimart");

function buildPricingProfile(model: Seedance25Definition): {
  readonly id: Seedance25PricingProfileId;
  readonly baseMicroUsd: number;
  readonly resolutionDurationMicroUsdMatrix: Partial<
    Record<VideoResolution, Record<number, number>>
  >;
} {
  const prices: Partial<Record<VideoResolution, number>> = model.pricing.usdPerSecondByResolution;
  const baseUsdPerSecond = prices[model.pricing.baseResolution];
  if (baseUsdPerSecond === undefined) {
    throw new Error(`Missing base price for ${model.id} at ${model.pricing.baseResolution}`);
  }
  const resolutionDurationMicroUsdMatrix: Partial<Record<VideoResolution, Record<number, number>>> =
    {};
  for (const resolution of model.capabilities.supportedResolutions) {
    const usdPerSecond = prices[resolution];
    if (usdPerSecond === undefined) {
      throw new Error(`Missing price for ${model.id} at ${resolution}`);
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

export const SEEDANCE_2_5_PRICING_PROFILES: Readonly<
  Record<Seedance25PricingProfileId, ReturnType<typeof buildPricingProfile>>
> = mapRecord(SEEDANCE_2_5_MODEL_DEFINITIONS, (model) => {
  const profileId = model.pricing.profileId;
  return [profileId, buildPricingProfile(model)] as const;
});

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
