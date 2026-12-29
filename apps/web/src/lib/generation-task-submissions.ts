import type {
  AngleImage,
  ApiFailure,
  ApiSuccess,
  DecomposeImageRequest,
  EditVideo,
  ExpandImage,
  GenerateImage,
  GenerateVideo,
  GenerationTaskSummary,
  InpaintImage,
  NodeFlowImageEdit,
  NodeFlowVideoEdit,
  RemoveBackgroundImage,
  UpscaleImage,
  VectorizeImage,
} from "@repo/shared";
import { i18n } from "@/i18n";
import { api } from "@/lib/api";
import { isBillingEnabled } from "@/lib/billing-display";
import { submitGenerationCommand } from "@/lib/generation-command-headers";
import { getGenerationSubmissionKey } from "@/lib/generation-submission-attempt";

async function readTask(
  response: Response,
  fallbackMessage: string,
): Promise<GenerationTaskSummary> {
  const json = (await response.json()) as ApiSuccess<{ task: GenerationTaskSummary }> | ApiFailure;
  if (!json.success) {
    throw new Error(json.error?.message || fallbackMessage);
  }
  return json.data.task;
}

async function submitDirectTask(
  input: GenerateImage | GenerateVideo,
  mediaType: "image" | "video",
  send: (headers: Record<string, string>) => Promise<Response>,
  idempotencyKey?: string,
) {
  const attempt = idempotencyKey ? null : getGenerationSubmissionKey(input, mediaType);
  const response = await submitGenerationCommand(send, idempotencyKey ?? attempt?.id);
  const task = await readTask(
    response,
    i18n.t(
      mediaType === "image"
        ? "canvas:actionBar.generateFailed"
        : "canvas:actionBar.generateVideoFailed",
    ),
  );
  attempt?.complete();
  return task;
}

interface GenerationApproval {
  approvedMicroUsd: number;
  beforePost?: () => void;
}

export async function submitImageTask(
  input: GenerateImage,
  idempotencyKey?: string,
  approval?: GenerationApproval,
) {
  return submitDirectTask(
    input,
    "image",
    (headers) => {
      // Clearance (including its retry) may have waited after the canvas save barrier.
      approval?.beforePost?.();
      const json = { ...input, ...(approval && { approvedMicroUsd: approval.approvedMicroUsd }) };
      return api.api["ai-images"].generate.$post({ json }, { headers });
    },
    idempotencyKey,
  );
}

export async function submitVideoTask(
  input: GenerateVideo,
  idempotencyKey?: string,
  approval?: GenerationApproval,
) {
  return submitDirectTask(
    input,
    "video",
    (headers) => {
      // Clearance (including its retry) may have waited after the canvas save barrier.
      approval?.beforePost?.();
      const json = { ...input, ...(approval && { approvedMicroUsd: approval.approvedMicroUsd }) };
      return api.api["ai-images"].video.$post({ json }, { headers });
    },
    idempotencyKey,
  );
}

function toolCommand<T extends object>(input: T, approvedMicroUsd?: number) {
  return isBillingEnabled() && approvedMicroUsd !== undefined
    ? { ...input, approvedMicroUsd }
    : input;
}

export async function submitVideoEditTask(
  input: EditVideo,
  idempotencyKey?: string,
  approvedMicroUsd?: number,
  beforePost?: () => void,
) {
  return readTask(
    await submitGenerationCommand((headers) => {
      beforePost?.();
      return api.api["ai-images"]["edit-video"].$post(
        { json: toolCommand(input, approvedMicroUsd) },
        { headers },
      );
    }, idempotencyKey),
    i18n.t("canvas:actionBar.videoEdit.failed"),
  );
}

export async function submitUpscaleTask(
  input: UpscaleImage,
  idempotencyKey?: string,
  approvedMicroUsd?: number,
  beforePost?: () => void,
) {
  return readTask(
    await submitGenerationCommand((headers) => {
      beforePost?.();
      return api.api["ai-images"].upscale.$post(
        { json: toolCommand(input, approvedMicroUsd) },
        { headers },
      );
    }, idempotencyKey),
    i18n.t("canvas:floatingToolbar.upscaleFailed"),
  );
}

export async function submitBackgroundRemovalTask(
  input: RemoveBackgroundImage,
  idempotencyKey?: string,
  approvedMicroUsd?: number,
  beforePost?: () => void,
) {
  return readTask(
    await submitGenerationCommand((headers) => {
      beforePost?.();
      return api.api["ai-images"]["remove-background"].$post(
        { json: toolCommand(input, approvedMicroUsd) },
        { headers },
      );
    }, idempotencyKey),
    i18n.t("canvas:floatingToolbar.removeBackgroundFailed"),
  );
}

export async function submitVectorizeTask(
  input: VectorizeImage,
  idempotencyKey?: string,
  approvedMicroUsd?: number,
) {
  return readTask(
    await submitGenerationCommand(
      (headers) =>
        api.api["ai-images"].vectorize.$post(
          { json: toolCommand(input, approvedMicroUsd) },
          { headers },
        ),
      idempotencyKey,
    ),
    i18n.t("canvas:floatingToolbar.vectorizeFailed"),
  );
}

export async function submitDecomposeTask(
  input: DecomposeImageRequest,
  idempotencyKey?: string,
  approvedMicroUsd?: number,
) {
  return readTask(
    await submitGenerationCommand(
      (headers) =>
        api.api["ai-images"].decompose.$post(
          { json: toolCommand(input, approvedMicroUsd) },
          { headers },
        ),
      idempotencyKey,
    ),
    i18n.t("canvas:floatingToolbar.decomposeFailed"),
  );
}

export async function submitAngleTask(
  input: AngleImage,
  idempotencyKey?: string,
  approvedMicroUsd?: number,
  beforePost?: () => void,
) {
  return readTask(
    await submitGenerationCommand((headers) => {
      beforePost?.();
      return api.api["ai-images"].angle.$post(
        { json: toolCommand(input, approvedMicroUsd) },
        { headers },
      );
    }, idempotencyKey),
    i18n.t("nodeFlow:runFailed"),
  );
}

export async function submitExpandTask(
  input: ExpandImage,
  idempotencyKey?: string,
  approvedMicroUsd?: number,
  beforePost?: () => void,
) {
  return readTask(
    await submitGenerationCommand((headers) => {
      beforePost?.();
      return api.api["ai-images"].expand.$post(
        { json: toolCommand(input, approvedMicroUsd) },
        { headers },
      );
    }, idempotencyKey),
    i18n.t("canvas:floatingToolbar.expandFailed"),
  );
}

export async function submitInpaintTask(
  input: InpaintImage,
  idempotencyKey?: string,
  approvedMicroUsd?: number,
  beforePost?: () => void,
) {
  return readTask(
    await submitGenerationCommand((headers) => {
      beforePost?.();
      return api.api["ai-images"].inpaint.$post(
        { json: toolCommand(input, approvedMicroUsd) },
        { headers },
      );
    }, idempotencyKey),
    i18n.t("canvas:actionBar.inpaintFailed"),
  );
}

export function submitNodeFlowImageEdit(
  request: NodeFlowImageEdit | NodeFlowVideoEdit,
  key: string,
  approval: GenerationApproval,
) {
  const args = [key, approval.approvedMicroUsd, approval.beforePost] as const;
  if (request.kind === "video-edit") return submitVideoEditTask(request.input, ...args);
  switch (request.operation) {
    case "remove-background":
      return submitBackgroundRemovalTask(request.input, ...args);
    case "upscale":
      return submitUpscaleTask(request.input, ...args);
    case "angle":
      return submitAngleTask(request.input, ...args);
    case "expand":
      return submitExpandTask(request.input, ...args);
    case "erase":
    case "repaint":
      return submitInpaintTask(request.input, ...args);
  }
}

export async function uploadInpaintMask(projectId: string, mask: Blob): Promise<string> {
  const input = {
    projectId,
    purpose: "mask" as const,
    filename: "inpaint-mask.png",
    contentType: "image/png" as const,
    fileSize: mask.size,
  };
  const presign = await (await api.api["ai-images"].presign.$post({ json: input })).json();
  if (!presign.success) throw new Error(presign.error.message);
  const uploaded = await fetch(presign.data.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "image/png" },
    body: mask,
  });
  if (!uploaded.ok) throw new Error(i18n.t("canvas:actionBar.inpaintFailed"));
  const confirmed = await (
    await api.api["ai-images"].presign.confirm.$post({ json: { ...input, key: presign.data.key } })
  ).json();
  if (!confirmed.success) throw new Error(confirmed.error.message);
  return confirmed.data.r2Url;
}
