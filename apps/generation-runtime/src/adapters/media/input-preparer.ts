import { extractImageTaskPayload, MAX_UPLOAD_SIZE } from "@repo/shared";
import { z } from "zod";
import type { PreparedAttempt, WorkflowTaskRecord } from "../../workflow/contracts";
import { readCompiledSubmission } from "../execution-spec";
import { buildExpandGeometry, getExpandMargins } from "../fal/expand";
import type { MediaProcessorBinding } from "./materializer";

const artifactSchema = z.object({
  r2Key: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  mediaType: z.literal("image"),
  fileSize: z.number().int().positive().max(MAX_UPLOAD_SIZE),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
});
const preparedSchema = z.object({
  status: z.literal("succeeded"),
  artifacts: z.array(artifactSchema).length(1),
});

export function needsInputPreparation(task: WorkflowTaskRecord): boolean {
  const payload = task.requestPayload as { inputPreparation?: unknown; operation?: unknown } | null;
  // Older ordinary-image tasks carry media-v1, but their original references need no conversion.
  return payload?.inputPreparation === "media-v1" && payload.operation !== "generate";
}

function replacePreparedUrls(value: unknown, replacements: Map<string, string>): unknown {
  if (typeof value === "string") return replacements.get(value) ?? value;
  if (Array.isArray(value)) return value.map((entry) => replacePreparedUrls(entry, replacements));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, replacePreparedUrls(entry, replacements)]),
    );
  }
  return value;
}

export async function normalizeInput(
  service: MediaProcessorBinding,
  {
    taskId,
    attemptId,
    sourceUrl,
    index,
    maskDimensions,
    resizeMaxDimension,
    imageFormat,
  }: {
    taskId: string;
    attemptId: string;
    sourceUrl: string;
    index: number;
    imageFormat: "preserve" | "jpeg-or-png";
    maskDimensions?: { width: number; height: number };
    resizeMaxDimension?: number;
  },
) {
  const response = preparedSchema.parse(
    await service.materialize({
      taskId,
      attemptId,
      purpose: "input",
      outputs: [
        {
          sourceUrl,
          index,
          mediaType: "image",
          imageFormat,
          ...(maskDimensions ? { maskDimensions } : {}),
          ...(resizeMaxDimension ? { resizeMaxDimension } : {}),
        },
      ],
    }),
  );
  const artifact = response.artifacts[0]!;
  if (maskDimensions && artifact.mimeType !== "image/png")
    throw new Error("Media input mask must preserve PNG alpha");
  if (imageFormat === "jpeg-or-png" && artifact.mimeType === "image/webp")
    throw new Error("Media input format is not supported for layer decomposition");
  const expectedKey = `generation-prepared/${taskId}/${attemptId}/${index}`;
  if (artifact.r2Key !== expectedKey) throw new Error("Media input artifact is outside task scope");
  return artifact;
}

export class ServiceBindingInputPreparer {
  constructor(
    private readonly service: MediaProcessorBinding,
    private readonly cdnBaseUrl: string,
  ) {}

  async prepare(task: WorkflowTaskRecord, attempt: PreparedAttempt): Promise<WorkflowTaskRecord> {
    const tagged = extractImageTaskPayload(task.requestPayload);
    if (tagged.operation === "generate") return task;
    const spec = readCompiledSubmission(task);
    const replacements = new Map<string, string>();
    const preparedTask = (payload: unknown, inputOverrides: Record<string, unknown> = {}) => ({
      ...task,
      requestPayload: {
        ...tagged,
        payload,
        ...(spec
          ? {
              executionSpec: {
                ...spec,
                input: {
                  ...(replacePreparedUrls(spec.input, replacements) as Record<string, unknown>),
                  ...inputOverrides,
                },
              },
            }
          : {}),
      },
    });
    if (
      tagged.operation !== "inpaint" &&
      tagged.operation !== "decompose" &&
      tagged.operation !== "expand"
    ) {
      throw new Error("Unexpected task input preparation");
    }
    const normalize = async (
      sourceUrl: string,
      index: number,
      maskDimensions?: { width: number; height: number },
      resizeMaxDimension?: number,
      imageFormat: "preserve" | "jpeg-or-png" = "preserve",
    ) => {
      const artifact = await normalizeInput(this.service, {
        taskId: task.taskId,
        attemptId: attempt.attemptId,
        sourceUrl,
        index,
        imageFormat,
        maskDimensions,
        resizeMaxDimension,
      });
      const url = `${this.cdnBaseUrl.replace(/\/$/, "")}/${artifact.r2Key}`;
      replacements.set(sourceUrl, url);
      return { ...artifact, url };
    };
    if (tagged.operation === "decompose") {
      const isBria = spec
        ? spec.adapterKind === "fal-decompose"
        : task.providerModel === "bria-ad-delayer";
      const maxDimension = isBria ? 800 : undefined;
      const image = await normalize(
        tagged.payload.imageUrl,
        0,
        undefined,
        maxDimension,
        isBria ? "preserve" : "jpeg-or-png",
      );
      if (maxDimension && (image.width > maxDimension || image.height > maxDimension)) {
        throw new Error("Bria input preparation exceeded the provider dimension limit");
      }
      return preparedTask({ ...tagged.payload, imageUrl: image.url });
    }
    if (tagged.operation === "expand") {
      const source = await normalize(tagged.payload.imageData, 0);
      const payload = {
        ...tagged.payload,
        imageData: source.url,
        actualWidth: source.width,
        actualHeight: source.height,
      };
      if (spec?.adapterKind === "fal-expand") {
        const margins = getExpandMargins(buildExpandGeometry(payload));
        return preparedTask(payload, {
          expand_left: margins.left,
          expand_right: margins.right,
          expand_top: margins.top,
          expand_bottom: margins.bottom,
        });
      }
      return preparedTask(payload);
    }
    const source = await normalize(tagged.payload.imageData, 0);
    const mask = await normalize(tagged.payload.maskData, 1, source);
    return preparedTask(
      { ...tagged.payload, imageData: source.url, maskData: mask.url },
      { image_urls: [source.url], mask_url: mask.url },
    );
  }
}
