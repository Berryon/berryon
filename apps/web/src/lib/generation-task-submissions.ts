import { i18n } from "@/i18n";
import { api } from "@/lib/api";
import { generationCommandHeaders } from "@/lib/generation-command-headers";
import type {
  ApiFailure,
  ApiSuccess,
  DecomposeImageRequest,
  EditVideo,
  ExpandImage,
  GenerateImage,
  GenerateVideo,
  GenerationTaskSummary,
  InpaintImage,
  RemoveBackgroundImage,
  UpscaleImage,
} from "@repo/shared";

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

export async function submitImageTask(input: GenerateImage) {
  return readTask(
    await api.api["ai-images"].generate.$post(
      { json: input },
      { headers: await generationCommandHeaders() },
    ),
    i18n.t("canvas:actionBar.generateFailed"),
  );
}

export async function submitVideoTask(input: GenerateVideo) {
  return readTask(
    await api.api["ai-images"].video.$post(
      { json: input },
      { headers: await generationCommandHeaders() },
    ),
    i18n.t("canvas:actionBar.generateVideoFailed"),
  );
}

export async function submitVideoEditTask(input: EditVideo) {
  return readTask(
    await api.api["ai-images"]["edit-video"].$post(
      { json: input },
      { headers: await generationCommandHeaders() },
    ),
    i18n.t("canvas:actionBar.videoEdit.failed"),
  );
}

export async function submitUpscaleTask(input: UpscaleImage) {
  return readTask(
    await api.api["ai-images"].upscale.$post(
      { json: input },
      { headers: await generationCommandHeaders() },
    ),
    i18n.t("canvas:floatingToolbar.upscaleFailed"),
  );
}

export async function submitBackgroundRemovalTask(input: RemoveBackgroundImage) {
  return readTask(
    await api.api["ai-images"]["remove-background"].$post(
      { json: input },
      { headers: await generationCommandHeaders() },
    ),
    i18n.t("canvas:floatingToolbar.removeBackgroundFailed"),
  );
}

export async function submitDecomposeTask(input: DecomposeImageRequest) {
  return readTask(
    await api.api["ai-images"].decompose.$post(
      { json: input },
      { headers: await generationCommandHeaders() },
    ),
    i18n.t("canvas:floatingToolbar.decomposeFailed"),
  );
}

export async function submitExpandTask(input: ExpandImage) {
  return readTask(
    await api.api["ai-images"].expand.$post(
      { json: input },
      { headers: await generationCommandHeaders() },
    ),
    i18n.t("canvas:floatingToolbar.expandFailed"),
  );
}

export async function submitInpaintTask(input: InpaintImage) {
  return readTask(
    await api.api["ai-images"].inpaint.$post(
      { json: input },
      { headers: await generationCommandHeaders() },
    ),
    i18n.t("canvas:actionBar.inpaintFailed"),
  );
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
