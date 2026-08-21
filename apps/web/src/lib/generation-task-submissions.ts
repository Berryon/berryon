import { i18n } from "@/i18n";
import { api } from "@/lib/api";
import { generationCommandHeaders } from "@/lib/generation-ticket";
import type {
  ApiFailure,
  ApiSuccess,
  DecomposeImageRequest,
  EditVideo,
  ExpandImage,
  GenerateImage,
  GenerateVideo,
  GenerationTaskSummary,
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
      { headers: await generationCommandHeaders("image-generate", input) },
    ),
    i18n.t("canvas:actionBar.generateFailed"),
  );
}

export async function submitVideoTask(input: GenerateVideo) {
  return readTask(
    await api.api["ai-images"].video.$post(
      { json: input },
      { headers: await generationCommandHeaders("video-generate", input) },
    ),
    i18n.t("canvas:actionBar.generateVideoFailed"),
  );
}

export async function submitVideoEditTask(input: EditVideo) {
  return readTask(
    await api.api["ai-images"]["edit-video"].$post(
      { json: input },
      { headers: await generationCommandHeaders("video-edit", input) },
    ),
    i18n.t("canvas:actionBar.videoEdit.failed"),
  );
}

export async function submitUpscaleTask(input: UpscaleImage) {
  return readTask(
    await api.api["ai-images"].upscale.$post(
      { json: input },
      { headers: await generationCommandHeaders("image-upscale", input) },
    ),
    i18n.t("canvas:floatingToolbar.upscaleFailed"),
  );
}

export async function submitBackgroundRemovalTask(input: RemoveBackgroundImage) {
  return readTask(
    await api.api["ai-images"]["remove-background"].$post(
      { json: input },
      { headers: await generationCommandHeaders("image-remove-background", input) },
    ),
    i18n.t("canvas:floatingToolbar.removeBackgroundFailed"),
  );
}

export async function submitDecomposeTask(input: DecomposeImageRequest) {
  return readTask(
    await api.api["ai-images"].decompose.$post(
      { json: input },
      { headers: await generationCommandHeaders("image-decompose", input) },
    ),
    i18n.t("canvas:floatingToolbar.decomposeFailed"),
  );
}

export async function submitExpandTask(input: ExpandImage) {
  return readTask(
    await api.api["ai-images"].expand.$post(
      { json: input },
      { headers: await generationCommandHeaders("image-expand", input) },
    ),
    i18n.t("canvas:floatingToolbar.expandFailed"),
  );
}
