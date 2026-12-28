export const GENERATION_ADAPTER_KINDS = [
  "fal-image",
  "fal-video",
  "fal-tool-image",
  "fal-decompose",
  "fal-expand",
  "apimart-image",
  "apimart-midjourney",
  "apimart-video",
  "apimart-decompose",
] as const;

export type GenerationAdapterKind = (typeof GENERATION_ADAPTER_KINDS)[number];

export type GenerationExecutionSpec = {
  version: 1;
  adapterKind: GenerationAdapterKind;
  endpoint: string;
  input: Record<string, unknown>;
};

const adapterKinds = new Set<string>(GENERATION_ADAPTER_KINDS);
const APIMART_ENDPOINTS: Partial<Record<GenerationAdapterKind, string>> = {
  "apimart-image": "v1/images/generations",
  "apimart-midjourney": "v1/midjourney/generations",
  "apimart-video": "v1/videos/generations",
  "apimart-decompose": "v1/images/generations",
};
const FAL_ENDPOINT = /^[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)+$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isGenerationAdapterKind(value: unknown): value is GenerationAdapterKind {
  return typeof value === "string" && adapterKinds.has(value);
}

function isSafeEndpoint(adapterKind: GenerationAdapterKind, endpoint: string): boolean {
  if (adapterKind === "fal-video")
    return (
      endpoint === "fal-ai/seedvr/upscale/video" ||
      /^meta\/muse-video-2\/(text|image|reference|video)-to-video$/.test(endpoint)
    );
  const apimartEndpoint = APIMART_ENDPOINTS[adapterKind];
  if (apimartEndpoint) return endpoint === apimartEndpoint;
  return endpoint.length <= 200 && FAL_ENDPOINT.test(endpoint);
}

export function parseGenerationExecutionSpec(value: unknown): GenerationExecutionSpec {
  if (!isRecord(value)) throw new Error("generation execution spec must be an object");
  if (value.version !== 1) throw new Error("unsupported generation execution spec version");
  if (!isGenerationAdapterKind(value.adapterKind)) {
    throw new Error("unsupported generation adapter kind");
  }
  if (typeof value.endpoint !== "string" || !isSafeEndpoint(value.adapterKind, value.endpoint)) {
    throw new Error("invalid generation provider endpoint");
  }
  if (!isRecord(value.input)) throw new Error("generation provider input must be an object");

  return {
    version: 1,
    adapterKind: value.adapterKind,
    endpoint: value.endpoint,
    input: value.input,
  };
}

export function readGenerationExecutionSpec(
  requestPayload: unknown,
): GenerationExecutionSpec | null {
  if (!isRecord(requestPayload) || !("executionSpec" in requestPayload)) return null;
  return parseGenerationExecutionSpec(requestPayload.executionSpec);
}
