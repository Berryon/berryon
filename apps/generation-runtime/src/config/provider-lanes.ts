import { type BackoffPolicy, FAL_ORDINARY_IMAGE_MODEL_CONFIGS } from "@repo/generation-core";
import {
  KLING_V4_LONG_IMAGE_DELIVERY_MS,
  KLING_V4_LONG_IMAGE_MODEL_ID,
  MAGI_2_DELIVERY_MS,
  MAGI_2_MODEL_ID,
} from "@repo/shared";
import {
  APIMART_IMAGE_GENERATIONS_ENDPOINT,
  APIMART_IMAGE_MODEL_CONFIGS,
} from "../adapters/apimart/images";
import {
  APIMART_MIDJOURNEY_GENERATIONS_ENDPOINT,
  APIMART_MIDJOURNEY_MODEL_CONFIGS,
} from "../adapters/apimart/midjourney";
import {
  APIMART_VIDEO_GENERATIONS_ENDPOINT,
  APIMART_VIDEO_MODEL_CONFIGS,
} from "../adapters/apimart/videos";
import { readCompiledSubmission } from "../adapters/execution-spec";
import { BRIA_DELAYER_ENDPOINT } from "../adapters/fal/decompose";
import { FLUX_OUTPAINT_ENDPOINT } from "../adapters/fal/expand";
import { BG_REMOVE_ENDPOINT, UPSCALE_ENDPOINT } from "../adapters/fal/tool-images";

export const PROVIDER_LANE_CONFIG_VERSION = 5 as const;

export type ProviderLaneConfig = {
  laneKey: string;
  provider: string;
  providerModel: string;
  providerEndpoint: string;
  maxActiveAttempts: number;
  leaseDurationMs: number;
  providerDeadlineMs: number;
  admissionBackoff: Readonly<BackoffPolicy>;
};

const IMAGE_BACKOFF = {
  baseMs: 2_000,
  maxMs: 30_000,
  jitterRatio: 0.15,
} as const;

const FAL_PROVIDER_LANE = { laneKey: "fal", maxActiveAttempts: 10 } as const;
const APIMART_PROVIDER_LANE = { laneKey: "apimart", maxActiveAttempts: 500 } as const;

const falImageLanes = Object.entries(FAL_ORDINARY_IMAGE_MODEL_CONFIGS).map(
  ([providerModel, config]): ProviderLaneConfig => ({
    ...FAL_PROVIDER_LANE,
    provider: "fal",
    providerModel,
    providerEndpoint: config.endpoint,
    leaseDurationMs: 120_000,
    providerDeadlineMs: 600_000,
    admissionBackoff: IMAGE_BACKOFF,
  }),
);

const apimartImageLanes = Object.keys(APIMART_IMAGE_MODEL_CONFIGS).map(
  (providerModel): ProviderLaneConfig => ({
    ...APIMART_PROVIDER_LANE,
    provider: "apimart",
    providerModel,
    providerEndpoint: APIMART_IMAGE_GENERATIONS_ENDPOINT,
    leaseDurationMs: 120_000,
    providerDeadlineMs:
      providerModel === KLING_V4_LONG_IMAGE_MODEL_ID ? KLING_V4_LONG_IMAGE_DELIVERY_MS : 600_000,
    admissionBackoff: IMAGE_BACKOFF,
  }),
);

const apimartVideoLanes = Object.keys(APIMART_VIDEO_MODEL_CONFIGS).map(
  (providerModel): ProviderLaneConfig => ({
    ...APIMART_PROVIDER_LANE,
    provider: "apimart",
    providerModel,
    providerEndpoint: APIMART_VIDEO_GENERATIONS_ENDPOINT,
    leaseDurationMs: 120_000,
    providerDeadlineMs: providerModel === MAGI_2_MODEL_ID ? MAGI_2_DELIVERY_MS : 1_200_000,
    admissionBackoff: IMAGE_BACKOFF,
  }),
);

const apimartMidjourneyLanes = Object.keys(APIMART_MIDJOURNEY_MODEL_CONFIGS).map(
  (providerModel): ProviderLaneConfig => ({
    ...APIMART_PROVIDER_LANE,
    provider: "apimart",
    providerModel,
    providerEndpoint: APIMART_MIDJOURNEY_GENERATIONS_ENDPOINT,
    leaseDurationMs: 120_000,
    providerDeadlineMs: 600_000,
    admissionBackoff: IMAGE_BACKOFF,
  }),
);

export const PROVIDER_LANES: readonly ProviderLaneConfig[] = [
  ...falImageLanes,
  {
    ...FAL_PROVIDER_LANE,
    provider: "fal",
    providerModel: "bria-ad-delayer",
    providerEndpoint: BRIA_DELAYER_ENDPOINT,
    leaseDurationMs: 120_000,
    providerDeadlineMs: 600_000,
    admissionBackoff: IMAGE_BACKOFF,
  },
  ...apimartImageLanes,
  ...apimartMidjourneyLanes,
  ...apimartVideoLanes,
  {
    ...FAL_PROVIDER_LANE,
    provider: "fal",
    providerModel: "fal-ai/seedvr/upscale/image",
    providerEndpoint: UPSCALE_ENDPOINT,
    leaseDurationMs: 120_000,
    providerDeadlineMs: 180_000,
    admissionBackoff: IMAGE_BACKOFF,
  },
  {
    ...FAL_PROVIDER_LANE,
    provider: "fal",
    providerModel: "bria-rmbg-2.0",
    providerEndpoint: BG_REMOVE_ENDPOINT,
    leaseDurationMs: 120_000,
    providerDeadlineMs: 120_000,
    admissionBackoff: IMAGE_BACKOFF,
  },
  {
    ...FAL_PROVIDER_LANE,
    provider: "fal",
    providerModel: FLUX_OUTPAINT_ENDPOINT,
    providerEndpoint: FLUX_OUTPAINT_ENDPOINT,
    leaseDurationMs: 120_000,
    providerDeadlineMs: 600_000,
    admissionBackoff: IMAGE_BACKOFF,
  },
];

export function resolveProviderLane(
  provider: string,
  providerModel: string,
  requestPayload?: unknown,
): ProviderLaneConfig {
  const spec = readCompiledSubmission({ provider, requestPayload });
  const lane = PROVIDER_LANES.find(
    (candidate) => candidate.provider === provider && candidate.providerModel === providerModel,
  );
  if (lane) return lane;
  if (!spec) throw new Error("unsupported_provider_lane");
  return {
    ...(provider === "fal" ? FAL_PROVIDER_LANE : APIMART_PROVIDER_LANE),
    provider,
    providerModel,
    providerEndpoint: spec.endpoint,
    leaseDurationMs: 120_000,
    providerDeadlineMs: spec.adapterKind === "apimart-video" ? 1_200_000 : 600_000,
    admissionBackoff: IMAGE_BACKOFF,
  };
}
