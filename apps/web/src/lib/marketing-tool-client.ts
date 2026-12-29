import {
  type AIModel,
  type AspectRatio,
  type DecomposeModel,
  type DecomposeTextMode,
  type GenerationTaskResult,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
  type ImageBackground,
  type ImageQuality,
  type ImageSize,
  type KlingLongImageOptions,
  type MarketingToolHistory,
  magi2ReferenceMediaByteLimit,
  type QuoteRuntimeOptions,
  quoteFixedOperationMicroUsd,
  quoteImageMicroUsd,
  quoteLayerizeMicroUsd,
  quoteUpscaleMicroUsd,
  resolveImageOutputCount,
  type ThumbnailOptions,
} from "@repo/shared";
import { ApiError, api, unwrap } from "@/lib/api";
import { getCurrentUserId } from "@/lib/auth-client";
import { isBillingEnabled } from "@/lib/billing-display";
import { submitGenerationCommand } from "@/lib/generation-command-headers";
import { normalizeImageFile } from "@/lib/image-upload-file";

export type MarketingToolImageContentType = "image/png" | "image/jpeg" | "image/webp";
export type MarketingToolOperation = "remove-background" | "upscale";

export async function analyzeImageToPrompt(imageUrl: string) {
  return unwrap(
    submitGenerationCommand((headers) =>
      api.api["marketing-tools"]["image-to-prompt"].$post(
        {
          json: { imageUrl },
        },
        { headers },
      ),
    ),
  );
}

function requireMarketingToolTask<T extends { task: { id: string } }>(response: T): T {
  if (typeof response.task?.id !== "string" || !response.task.id.trim()) {
    throw new Error("The task could not be created.");
  }
  return response;
}

export function isMarketingToolImageContentType(
  value: string,
): value is MarketingToolImageContentType {
  return value === "image/png" || value === "image/jpeg" || value === "image/webp";
}

function assertMarketingOwner(owner?: string) {
  if (owner && owner !== getCurrentUserId())
    throw new ApiError("Unauthorized", "UNAUTHORIZED", undefined, 401);
}

export async function uploadMarketingToolImage(file: File, owner?: string) {
  return (await uploadMarketingToolSource(file, owner)).cdnUrl;
}

export async function uploadMarketingToolSource(file: File, owner?: string) {
  const normalizedFile = await normalizeImageFile(file);
  if (!normalizedFile || !isMarketingToolImageContentType(normalizedFile.type)) {
    throw new Error("Unsupported image type");
  }
  assertMarketingOwner(owner);
  const contentType = normalizedFile.type;
  const presign = await unwrap(
    api.api["marketing-tools"].upload.$post({
      json: {
        contentType,
        fileSize: normalizedFile.size,
        filename: normalizedFile.name,
      },
    }),
  );
  const upload = await fetch(presign.uploadUrl, {
    method: "PUT",
    body: normalizedFile,
    headers: { "Content-Type": contentType },
  });
  if (!upload.ok) throw new Error(`Upload failed with status ${upload.status}`);

  assertMarketingOwner(owner);
  const confirmed = await unwrap(
    api.api["marketing-tools"].upload.confirm.$post({
      json: {
        contentType,
        fileSize: normalizedFile.size,
        filename: normalizedFile.name,
        key: presign.key,
      },
    }),
  );
  return confirmed;
}

export async function uploadMarketingReferenceMedia(file: File) {
  if (!magi2ReferenceMediaByteLimit(file.type)) throw new Error("Unsupported media type");
  const presign = await unwrap(
    api.api["marketing-tools"].upload.reference.$post({
      json: { contentType: file.type as "video/mp4", fileSize: file.size, filename: file.name },
    }),
  );
  const upload = await fetch(presign.uploadUrl, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": file.type },
  });
  if (!upload.ok) throw new Error(`Upload failed with status ${upload.status}`);
  const confirmed = await unwrap(
    api.api["marketing-tools"].upload.reference.confirm.$post({
      json: {
        contentType: file.type as "video/mp4",
        fileSize: file.size,
        filename: file.name,
        key: presign.key,
      },
    }),
  );
  return confirmed.cdnUrl;
}

export function buildMarketingToolImageBody({
  aspectRatio = "4:5",
  background,
  model = "gpt-image-2.6-flare",
  imageSize = "1K",
  quality = "medium",
  prompt,
  promptSlug,
  referenceImageUrl,
  referenceImageUrls,
  longImage,
  toolSlug,
  quoteRuntime,
  thumbnail,
}: {
  aspectRatio?: AspectRatio;
  background?: ImageBackground;
  model?: AIModel;
  imageSize?: ImageSize;
  quality?: ImageQuality;
  prompt?: string;
  promptSlug?: string;
  referenceImageUrl?: string;
  referenceImageUrls?: string[];
  longImage?: KlingLongImageOptions;
  toolSlug: string;
  quoteRuntime?: QuoteRuntimeOptions;
  thumbnail?: ThumbnailOptions;
}) {
  let referenceImages: string[] | undefined;
  if (referenceImageUrls?.length) referenceImages = referenceImageUrls;
  else if (referenceImageUrl) referenceImages = [referenceImageUrl];
  const approvedMicroUsd = isBillingEnabled()
    ? estimateMarketingToolImageMicroUsd(
        toolSlug === "ai-background-changer" ? "nano-banana-2.1" : model,
        aspectRatio,
        imageSize,
        quality,
        referenceImages?.length ?? 0,
        longImage,
        quoteRuntime,
      )
    : undefined;
  if (approvedMicroUsd === null) throw new Error("A price is unavailable for this request.");
  return {
    ...(approvedMicroUsd !== undefined ? { approvedMicroUsd } : {}),
    toolSlug,
    ...(thumbnail ? { thumbnail } : {}),
    ...(promptSlug?.trim() ? { promptSlug } : {}),
    ...(prompt ? { prompt } : {}),
    model,
    aspectRatio,
    imageSize,
    numberOfImages: 1,
    ...(background && background !== "auto" ? { background } : {}),
    ...(longImage ? { longImage } : { quality }),
    ...(referenceImages ? { referenceImages } : {}),
  };
}

export type MarketingToolImageBody = ReturnType<typeof buildMarketingToolImageBody>;

export async function sendMarketingToolImageBody(
  body: MarketingToolImageBody,
  attempt?: { key: string; owner: string },
) {
  return requireMarketingToolTask(
    await submitGenerationCommand((headers) => {
      assertMarketingOwner(attempt?.owner);
      return unwrap(api.api["marketing-tools"].generate.$post({ json: body }, { headers }));
    }, attempt?.key),
  );
}

export function generateMarketingToolImage(
  input: Parameters<typeof buildMarketingToolImageBody>[0],
) {
  return sendMarketingToolImageBody(buildMarketingToolImageBody(input));
}

export function estimateMarketingToolImageMicroUsd(
  model: AIModel,
  aspectRatio: AspectRatio,
  imageSize: ImageSize = "1K",
  quality: ImageQuality = "medium",
  referenceImageCount = 0,
  longImage?: Pick<KlingLongImageOptions, "skill" | "length">,
  quoteRuntime?: QuoteRuntimeOptions,
) {
  try {
    return quoteImageMicroUsd(
      {
        aspectRatio,
        imageSize,
        modelId: model,
        numberOfImages: resolveImageOutputCount(getImageModelConfig(model), 1),
        referenceImageCount,
        quality,
        ...(longImage ? { longImage } : {}),
        ...(getImageModelConfig(model).supportsCustomDimensions
          ? (getDefaultGptImage2Dimensions(aspectRatio) ?? {})
          : {}),
      },
      quoteRuntime,
    ).microUsd;
  } catch {
    return null;
  }
}

export async function runMarketingToolOperation({
  imageUrl,
  width,
  height,
  operation,
  upscaleFactor = "x2",
  quoteRuntime,
  owner,
}: {
  upscaleFactor?: "x2" | "x4";
  quoteRuntime?: QuoteRuntimeOptions;
  owner?: string;
  imageUrl: string;
  width: number;
  height: number;
  operation: MarketingToolOperation;
}) {
  function ownedHeaders(headers: Record<string, string>) {
    assertMarketingOwner(owner);
    return headers;
  }
  if (operation === "upscale") {
    return requireMarketingToolTask(
      await unwrap(
        submitGenerationCommand((headers) =>
          api.api["marketing-tools"].upscale.$post(
            {
              json: {
                imageUrl,
                toolSlug: "ai-image-upscaler",
                upscaleFactor,
                approvedMicroUsd: isBillingEnabled()
                  ? quoteUpscaleMicroUsd(
                      {
                        inputWidth: width,
                        inputHeight: height,
                        factor: upscaleFactor,
                      },
                      quoteRuntime,
                    ).microUsd
                  : undefined,
              },
            },
            { headers: ownedHeaders(headers) },
          ),
        ),
      ),
    );
  }

  return requireMarketingToolTask(
    await unwrap(
      submitGenerationCommand((headers) =>
        api.api["marketing-tools"]["remove-background"].$post(
          {
            json: {
              imageUrl,
              toolSlug: "ai-background-remover",
              approvedMicroUsd: isBillingEnabled()
                ? quoteFixedOperationMicroUsd("background-remove", quoteRuntime).microUsd
                : undefined,
            },
          },
          { headers: ownedHeaders(headers) },
        ),
      ),
    ),
  );
}

export async function getMarketingToolTask(taskId: string) {
  const data = await unwrap(
    api.api["marketing-tools"].status.$post({ json: { taskIds: [taskId] } }),
  );
  return data.tasks[0] ?? null;
}

export async function getMarketingToolHistoryPage(input: MarketingToolHistory) {
  return unwrap(api.api["marketing-tools"].history.$post({ json: input }));
}

export async function cancelMarketingToolTask(taskId: string) {
  const data = await unwrap(
    api.api["generation-tasks"].cancel.$post({ json: { taskIds: [taskId] } }),
  );
  return data.tasks.find((task) => task.id === taskId) ?? null;
}

export async function continueMarketingToolTask(taskId: string, mediaId?: string) {
  return unwrap(
    api.api["marketing-tools"].continue.$post({
      json: { taskId, ...(mediaId ? { mediaId } : {}) },
    }),
  );
}

export function buildMarketingLayerizeRequest(
  imageUrl: string,
  {
    model = "seedream-5-pro",
    textMode = "font",
  }: { model?: DecomposeModel; textMode?: DecomposeTextMode } = {},
) {
  if (model === "bria-ad-delayer") {
    return { imageUrl, model, textMode, toolSlug: "bria-ad-delayer" as const };
  }
  return {
    imageUrl,
    model,
    mode: "fast" as const,
    toolSlug: "image-layer-separator" as const,
  };
}

export async function runMarketingLayerize(
  imageUrl: string,
  {
    model = "seedream-5-pro",
    textMode = "font",
    quoteRuntime,
  }: {
    model?: DecomposeModel;
    textMode?: DecomposeTextMode;
    quoteRuntime?: QuoteRuntimeOptions;
  } = {},
) {
  return requireMarketingToolTask(
    await unwrap(
      submitGenerationCommand((headers) =>
        api.api["marketing-tools"].layerize.$post(
          {
            json: {
              ...buildMarketingLayerizeRequest(imageUrl, { model, textMode }),
              approvedMicroUsd: !isBillingEnabled()
                ? undefined
                : model === "bria-ad-delayer"
                  ? quoteFixedOperationMicroUsd("image-bria-delayer", quoteRuntime).microUsd
                  : quoteLayerizeMicroUsd({ mode: "fast" }, quoteRuntime).microUsd,
            },
          },
          { headers },
        ),
      ),
    ),
  );
}

export function getMarketingLayerResults(task: { results?: GenerationTaskResult[] | null } | null) {
  return (task?.results ?? [])
    .flatMap((result) => {
      const metadata = result.layerMetadata;
      if (result.mediaType !== "image" || !metadata) return [];
      return [
        {
          bbox: metadata.bbox,
          canvasSize: metadata.canvasSize,
          description: metadata.description,
          editable: metadata.editable,
          height: result.height,
          hidden: metadata.hidden ?? false,
          imageFit: metadata.imageFit,
          imageStyle: metadata.imageStyle,
          index: metadata.layerIndex,
          layoutBounds: metadata.layoutBounds,
          mediaId: result.mediaId,
          name: metadata.name,
          pairId: metadata.pairId,
          textMode: metadata.textMode,
          type: metadata.layerType,
          url: result.url,
          width: result.width,
          zOrder: metadata.zOrder ?? metadata.layerIndex,
        },
      ];
    })
    .sort((left, right) => left.zOrder - right.zOrder || left.index - right.index);
}

type GeneratedMarketingToolTask = Awaited<ReturnType<typeof generateMarketingToolImage>>["task"];
type PolledMarketingToolTask = NonNullable<Awaited<ReturnType<typeof getMarketingToolTask>>>;

export type MarketingToolTask = GeneratedMarketingToolTask | PolledMarketingToolTask;
