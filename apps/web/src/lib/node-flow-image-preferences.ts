import { type NodeFlowImageDraft, nodeFlowImageDraftSchema } from "@repo/shared";
import {
  getNodeFlowImageModelDefaults,
  NODE_FLOW_DEFAULT_IMAGE_MODEL,
} from "./node-flow-image-models";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings";

type ImageModel = NodeFlowImageDraft["model"];
type ImageParameters = Partial<Omit<NodeFlowImageDraft, "model">>;
type ImageCount = 1 | 2 | 3 | 4;
type ModelPreferences = ImageParameters & { count?: ImageCount };
type PreferenceStorage = Pick<Storage, "getItem" | "setItem">;

export type NodeFlowImagePreferencePatch = {
  image?: ImageParameters;
  count?: ImageCount;
};

const STORAGE_KEY = "berryon:node-flow:image-preferences:v1";
const PARAMETER_GROUPS = [
  ["imageSize", "midjourneyOptions"],
  ["quality"],
  ["aspectRatio", "width", "height"],
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function supportedModel(value: unknown): ImageModel | null {
  const parsed = nodeFlowImageDraftSchema.shape.model.safeParse(value);
  if (!parsed.success || !getNodeFlowImageModelDefaults(parsed.data)) return null;
  return parsed.data;
}

function resolveImage(model: ImageModel, parameters: ImageParameters): NodeFlowImageDraft | null {
  const defaults = getNodeFlowImageModelDefaults(model);
  if (!defaults) return null;
  const image = { ...defaults, ...parameters, model };
  if (image.aspectRatio === "auto" && defaults.width !== undefined) {
    delete image.width;
    delete image.height;
  }
  const parsed = nodeFlowImageDraftSchema.safeParse(image);
  if (!parsed.success) return null;
  try {
    resolveNodeFlowImageGeneration({ draft: { prompt: "", count: 1, image: parsed.data } }, 0);
    return parsed.data;
  } catch {
    return null;
  }
}

/** Ignore invalid fields without allowing one damaged parameter to discard the others. */
function readParameters(
  model: ImageModel,
  input: unknown,
  previous: ImageParameters = {},
): ImageParameters {
  if (!isRecord(input)) return { ...previous };
  let accepted = { ...previous };
  for (const group of PARAMETER_GROUPS) {
    const fields = Object.fromEntries(
      group.flatMap((key) => {
        if (!Object.hasOwn(input, key)) return [];
        const parsed = nodeFlowImageDraftSchema.shape[key].safeParse(input[key]);
        return parsed.success ? [[key, parsed.data]] : [];
      }),
    );
    const combined = { ...accepted, ...fields };
    if (resolveImage(model, combined)) {
      accepted = combined;
      continue;
    }
    for (const [key, value] of Object.entries(fields)) {
      const candidate = { ...accepted, [key]: value };
      if (resolveImage(model, candidate)) accepted = candidate;
    }
  }
  return accepted;
}

function readCount(image: NodeFlowImageDraft, value: unknown): ImageCount | undefined {
  if (value !== 1 && value !== 2 && value !== 3 && value !== 4) return undefined;
  try {
    resolveNodeFlowImageGeneration({ draft: { prompt: "", count: value, image } }, 0);
    return value;
  } catch {
    return undefined;
  }
}

export function createNodeFlowImagePreferences(
  storage?: PreferenceStorage,
  defaultModel: ImageModel = NODE_FLOW_DEFAULT_IMAGE_MODEL,
) {
  let lastModel = defaultModel;
  const modelConfigs = new Map<ImageModel, ModelPreferences>();
  try {
    const serialized = storage?.getItem(STORAGE_KEY);
    const stored: unknown = serialized ? JSON.parse(serialized) : null;
    if (isRecord(stored) && stored.version === 1) {
      if (isRecord(stored.lastUsedModels)) {
        lastModel = supportedModel(stored.lastUsedModels.image) ?? lastModel;
      }
      if (isRecord(stored.modelConfigs)) {
        for (const [key, value] of Object.entries(stored.modelConfigs)) {
          const model = supportedModel(key);
          if (!model || !isRecord(value)) continue;
          const parameters = readParameters(model, value);
          const image = resolveImage(model, parameters);
          if (!image) continue;
          const count = readCount(image, value.count);
          modelConfigs.set(model, { ...parameters, ...(count !== undefined && { count }) });
        }
      }
    }
  } catch {
    // Browser privacy settings and malformed storage must not prevent node creation.
  }

  function persist() {
    try {
      storage?.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: 1,
          lastUsedModels: { image: lastModel },
          modelConfigs: Object.fromEntries(modelConfigs),
        }),
      );
    } catch {
      // Keep the current session's preferences even if persistence is unavailable.
    }
  }

  function forModel(model: ImageModel, currentCount: ImageCount) {
    if (!supportedModel(model)) return null;
    const { count, ...parameters } = modelConfigs.get(model) ?? {};
    const image = resolveImage(model, parameters);
    if (!image) return null;
    // A count the model cannot make (2x on a one-image model) falls back to 1x instead of
    // making the model unselectable; the picker tells the user the count changed.
    return { image, count: readCount(image, count ?? currentCount) ?? 1 };
  }

  return {
    forNewNode() {
      // The supported default and all remembered parameters were validated above.
      const result = forModel(lastModel, 1);
      if (result) return result;
      return {
        image: getNodeFlowImageModelDefaults(defaultModel)!,
        count: 1 as const,
      };
    },
    forModel,
    rememberModel(model: ImageModel) {
      if (!supportedModel(model)) return;
      lastModel = model;
      persist();
    },
    rememberEdit(model: ImageModel, patch: NodeFlowImagePreferencePatch) {
      if (!supportedModel(model)) return;
      const { count: previousCount, ...previous } = modelConfigs.get(model) ?? {};
      const parameters = readParameters(model, patch.image, previous);
      const image = resolveImage(model, parameters);
      if (!image) return;
      const count = readCount(image, patch.count) ?? previousCount;
      modelConfigs.set(model, { ...parameters, ...(count !== undefined && { count }) });
      persist();
    },
  };
}
