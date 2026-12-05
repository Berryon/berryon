import {
  type DeliverableRender,
  type GenerationTaskMetadata,
  generationTaskMetadataSchema,
  KLING_V4_LONG_IMAGE_MODEL_ID,
} from "@repo/shared";
import { z } from "zod";
import type {
  MaterializedArtifact,
  PreparedAttempt,
  ProviderOutput,
  WorkflowTaskRecord,
} from "../../workflow/contracts";
import {
  GENERATION_RECOVERY_WINDOW_MS,
  getGenerationDeliveryDeadline,
  isRecoverableDeliveryTimeout,
} from "../../workflow/delivery-policy";
import type { OutputModerationPort, OutputModerationResult } from "../moderation/output-moderation";

const artifactCoverSchema = z.object({
  r2Key: z.string().min(1).max(256),
  mediaType: z.literal("image"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  fileSize: z.number().int().positive(),
  mimeType: z.literal("image/webp"),
});

const artifactSchema = z.discriminatedUnion("mediaType", [
  z.object({
    r2Key: z.string().min(1).max(256),
    mediaType: z.literal("image"),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    fileSize: z.number().int().positive(),
    mimeType: z.string().min(1).max(120),
  }),
  z.object({
    r2Key: z.string().min(1).max(256),
    mediaType: z.literal("video"),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    duration: z.number().nonnegative().optional(),
    fileSize: z.number().int().positive(),
    mimeType: z.string().min(1).max(120),
    cover: artifactCoverSchema.optional(),
  }),
]);

const responseSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("succeeded"),
    artifacts: z.array(artifactSchema).min(1).max(8),
  }),
  z.object({
    status: z.literal("unsupported"),
    code: z.string(),
    message: z.string(),
  }),
]);

const discardResponseSchema = z.object({
  status: z.literal("discarded"),
  deleted: z.number().int().nonnegative().max(8),
});

export interface MediaProcessorBinding {
  materialize(input: unknown): Promise<unknown>;
  discard?(input: unknown): Promise<unknown>;
  previewLogo?(input: unknown): Promise<{ sha256: string; jpeg: ArrayBuffer }>;
}

const MEDIA_SERVICE_BATCH_SIZE = 8;

function orderOutputs(outputs: readonly ProviderOutput[]): ProviderOutput[] {
  const ordered = [...outputs].sort((left, right) => left.index - right.index);
  for (let index = 1; index < ordered.length; index += 1) {
    if (ordered[index - 1]?.index === ordered[index]?.index) {
      throw new Error("provider output indexes must be unique");
    }
  }
  return ordered;
}

function withProviderMetadata(
  output: ProviderOutput,
  artifact: MaterializedArtifact,
): MaterializedArtifact {
  if (artifact.mediaType !== output.mediaType) {
    throw new Error("media processor returned an artifact with the wrong media type");
  }

  return {
    ...artifact,
    ...(output.layerMetadata === undefined ? {} : { layerMetadata: output.layerMetadata }),
  };
}

function mediaServiceOutput(
  output: ProviderOutput,
  exactLogo?: GenerationTaskMetadata["exactLogo"],
  reviewedSha256?: string,
  render?: DeliverableRender,
) {
  return {
    ...(output.sourceUrl ? { sourceUrl: output.sourceUrl } : {}),
    ...(output.layerRender ? { layerRender: output.layerRender } : {}),
    mediaType: output.mediaType,
    ...(output.mediaType === "image" ? { imageFormat: "preserve" } : {}),
    ...(exactLogo || render ? { exactLogo, render, reviewedSha256, imageFormat: "logo-png" } : {}),
    index: output.index,
  };
}

async function materializeBatch(
  service: MediaProcessorBinding,
  taskId: string,
  attemptId: string,
  outputs: readonly ProviderOutput[],
  deadlineAt: number,
  options: {
    purpose?: "input";
    render?: DeliverableRender;
    exactLogo?: GenerationTaskMetadata["exactLogo"];
    reviewedDigests?: Record<number, string>;
  } = {},
): Promise<MaterializedArtifact[]> {
  const { purpose, exactLogo, reviewedDigests, render } = options;
  const remaining = deadlineAt - Date.now();
  if (remaining <= 0) throw new Error("media materialization timed out");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("media materialization timed out")), remaining);
  });
  let result: unknown;
  try {
    result = await Promise.race([
      service.materialize({
        taskId,
        attemptId,
        deadlineAt,
        ...(purpose ? { purpose } : {}),
        // Provider layer metadata is business data. Keep it in the runtime,
        // while forwarding only the source reference or validated render descriptor. The media boundary probes
        // video bytes and is the sole owner of width, height, and duration.
        outputs: outputs.map((output) =>
          mediaServiceOutput(output, exactLogo, reviewedDigests?.[output.index], render),
        ),
      }),
      timeout,
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
  if (Date.now() >= deadlineAt) throw new Error("media materialization timed out");
  const response = responseSchema.parse(result);
  if (response.status === "unsupported") {
    throw new Error(`media processor does not support this output: ${response.code}`);
  }
  if (response.artifacts.length !== outputs.length) {
    throw new Error("media processor returned an unexpected artifact count");
  }

  const artifactsByKey = new Map(response.artifacts.map((artifact) => [artifact.r2Key, artifact]));
  return outputs.map((output) => {
    const prefix = purpose === "input" ? "generation-prepared" : "generation-results";
    const artifact = artifactsByKey.get(`${prefix}/${taskId}/${attemptId}/${output.index}`);
    if (!artifact) {
      throw new Error("media processor returned artifacts that do not align with provider indexes");
    }
    if (
      render &&
      (artifact.width !== render.width ||
        artifact.height !== render.height ||
        artifact.mimeType !== "image/png")
    )
      throw new Error("Deliverable materialization failed its export contract");
    if (exactLogo && artifact.mimeType !== "image/png") throw new Error("Expected composed PNG");
    return withProviderMetadata(output, artifact);
  });
}

type MaterializeInput = {
  task: WorkflowTaskRecord;
  attempt: PreparedAttempt;
  outputs: readonly ProviderOutput[];
  reviewedDigests?: Record<number, string>;
};

function materializationDeadline(task: WorkflowTaskRecord) {
  const now = Date.now();
  const materializeBudgetMs =
    task.providerModel === KLING_V4_LONG_IMAGE_MODEL_ID ? 360_000 : 240_000;
  let deadlineAt = now + materializeBudgetMs;
  if (task.createdAt) {
    const createdAt = new Date(task.createdAt);
    const taskDeadline = isRecoverableDeliveryTimeout(task)
      ? createdAt.getTime() + GENERATION_RECOVERY_WINDOW_MS
      : getGenerationDeliveryDeadline(
          createdAt,
          task.type ?? "image_generate",
          task.providerModel,
        ).getTime();
    deadlineAt = Math.min(deadlineAt, taskDeadline);
  }
  return deadlineAt;
}

export function taskExactLogo(task: WorkflowTaskRecord) {
  const tagged = task.requestPayload as { metadata?: unknown } | null;
  return generationTaskMetadataSchema.pick({ exactLogo: true }).parse(tagged?.metadata ?? {})
    .exactLogo;
}

export function taskDeliverableRender(task: Pick<WorkflowTaskRecord, "requestPayload">) {
  const tagged = task.requestPayload as { metadata?: unknown } | null;
  return generationTaskMetadataSchema.pick({ deliverable: true }).parse(tagged?.metadata ?? {})
    .deliverable?.render;
}
function baseAttempt(input: MaterializeInput) {
  return input.attempt.attemptId + (taskDeliverableRender(input.task) ? "-plate" : "-logo");
}

export class ServiceBindingMaterializer {
  constructor(
    private readonly service: MediaProcessorBinding,
    private readonly cdnBaseUrl?: string,
  ) {}

  private async discardIndexes(
    taskId: string,
    attemptId: string,
    indexes: number[],
  ): Promise<void> {
    if (!this.service.discard) throw new Error("media processor discard is not configured");
    for (let start = 0; start < indexes.length; start += MEDIA_SERVICE_BATCH_SIZE) {
      discardResponseSchema.parse(
        await this.service.discard({
          taskId,
          attemptId,
          indexes: indexes.slice(start, start + MEDIA_SERVICE_BATCH_SIZE),
        }),
      );
    }
  }

  private baseUrl(
    input: MaterializeInput,
    index: number,
    prefix: "generation-prepared" | "generation-results",
  ) {
    if (!this.cdnBaseUrl) throw new Error("Missing media CDN for logo composition");
    return `${this.cdnBaseUrl.replace(/\/$/, "")}/${prefix}/${input.task.taskId}/${baseAttempt(input)}/${index}`;
  }

  async reviewComposition(input: MaterializeInput, moderation: OutputModerationPort) {
    const exactLogo = taskExactLogo(input.task);
    const render = taskDeliverableRender(input.task);
    if ((!exactLogo && !render) || !this.service.previewLogo)
      throw new Error("Missing logo review service");
    const deadlineAt = materializationDeadline(input.task);
    const outputs = orderOutputs(input.outputs);
    const reviewedDigests: Record<number, string> = {};
    let verdict: OutputModerationResult = { kind: "clear" };
    for (const output of outputs) {
      if (output.mediaType !== "image" || !output.sourceUrl)
        throw new Error("Expected logo base image");
      const sourceUrl = this.baseUrl(input, output.index, "generation-prepared");
      await materializeBatch(
        this.service,
        input.task.taskId,
        baseAttempt(input),
        [output],
        deadlineAt,
        { purpose: "input" },
      );
      const { sha256, jpeg } = await this.service.previewLogo({
        sourceUrl,
        exactLogo,
        render,
        deadlineAt,
      });
      if (
        !/^[a-f0-9]{64}$/.test(sha256) ||
        !(jpeg instanceof ArrayBuffer) ||
        !jpeg.byteLength ||
        jpeg.byteLength > 2 * 1024 * 1024
      )
        throw new Error("Invalid composition review image");
      const reviewed = await moderation.review({
        outputs: [
          {
            mediaType: "image",
            index: output.index,
            sourceUrl: `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}`,
          },
        ],
      });
      if (
        reviewed.kind === "blocked" ||
        (reviewed.kind === "unavailable" && reviewed.reason !== "not_configured")
      )
        return { verdict: reviewed, reviewedDigests: {} };
      if (reviewed.kind === "unavailable") verdict = reviewed;
      reviewedDigests[output.index] = sha256;
    }
    return { verdict, reviewedDigests };
  }

  async materialize(input: MaterializeInput): Promise<readonly MaterializedArtifact[]> {
    const outputs = orderOutputs(input.outputs);
    if (outputs.length === 0) {
      throw new Error("provider outputs must not be empty");
    }
    const deadlineAt = materializationDeadline(input.task);
    const exactLogo = taskExactLogo(input.task);
    const render = taskDeliverableRender(input.task);
    const artifacts: MaterializedArtifact[] = [];
    for (let start = 0; start < outputs.length; start += MEDIA_SERVICE_BATCH_SIZE) {
      if (Date.now() >= deadlineAt) throw new Error("media materialization timed out");
      let batch = outputs.slice(start, start + MEDIA_SERVICE_BATCH_SIZE);
      if (exactLogo || render) {
        batch = batch.map((output) => {
          if (!input.reviewedDigests?.[output.index])
            throw new Error("Missing reviewed composition digest");
          return {
            mediaType: "image",
            index: output.index,
            sourceUrl: this.baseUrl(input, output.index, "generation-prepared"),
          };
        });
        await materializeBatch(
          this.service,
          input.task.taskId,
          baseAttempt(input),
          batch,
          deadlineAt,
        );
        batch = batch.map((output) => ({
          mediaType: "image",
          index: output.index,
          sourceUrl: this.baseUrl(input, output.index, "generation-results"),
        }));
      }
      artifacts.push(
        ...(await materializeBatch(
          this.service,
          input.task.taskId,
          input.attempt.attemptId,
          batch,
          deadlineAt,
          { exactLogo, render, reviewedDigests: input.reviewedDigests },
        )),
      );
    }
    return artifacts;
  }

  async discard(input: {
    taskId: string;
    attemptId: string;
    indexes: readonly number[];
  }): Promise<void> {
    await this.discardIndexes(input.taskId, input.attemptId, [...input.indexes]);
  }
}
