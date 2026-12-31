import type { AllowedAssetMediaType } from "@repo/shared";
import { i18n } from "@/i18n";
import { api } from "@/lib/api";
import { accountRequest } from "@/lib/auth-client";
import { normalizeImageFile } from "@/lib/image-upload-file";
import { shrinkImageForUpload } from "@/lib/image-upload-shrink";
import { uploadErrorMessage } from "@/lib/upload-error-message";

interface ImageDimensions {
  width: number;
  height: number;
}

export interface UploadedCanvasReference {
  id: string;
  r2Url: string;
  width: number;
  height: number;
}

function readReferenceDimensions(file: File): Promise<ImageDimensions> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image(); // cdn-image-ok: src is a local blob: URL from File.
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(i18n.t("canvas:errors.readImageDimensionsFailed")));
    };
    img.src = url;
  });
}

export async function uploadCanvasReferenceFile(
  input: File,
  { ownerId, signal }: { ownerId: string; signal: AbortSignal },
): Promise<UploadedCanvasReference> {
  const account = accountRequest(ownerId, signal);
  const original = await normalizeImageFile(input);
  if (!original) throw new Error(i18n.t("canvas:errors.uploadUnsupportedType"));
  const file = await shrinkImageForUpload(original);
  const dimensions = await readReferenceDimensions(file);
  const contentType = file.type as AllowedAssetMediaType;
  const presignRes = await api.api.assets.presign.$post(
    { json: { contentType, fileSize: file.size, filename: file.name } },
    account,
  );
  const presignJson = await presignRes.json();
  if (!presignJson.success) {
    const error = (presignJson as { error?: { code?: string; message?: string } }).error;
    throw new Error(uploadErrorMessage(error, "canvas:errors.presignUploadFailed"));
  }

  const uploadRes = await fetch(presignJson.data.uploadUrl, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": file.type },
    signal: AbortSignal.any([signal, AbortSignal.timeout(180_000)]),
  });
  if (!uploadRes.ok) {
    throw new Error(i18n.t("canvas:errors.uploadStorageFailed", { status: uploadRes.status }));
  }

  const confirmRes = await api.api.assets.presign.confirm.$post(
    {
      json: {
        key: presignJson.data.key,
        filename: file.name,
        contentType,
        fileSize: file.size,
        width: dimensions.width,
        height: dimensions.height,
      },
    },
    account,
  );
  const confirmJson = await confirmRes.json();
  if (!confirmJson.success) {
    const error = (confirmJson as { error?: { code?: string; message?: string } }).error;
    throw new Error(uploadErrorMessage(error, "canvas:errors.confirmUploadFailed"));
  }
  const r2Url = confirmJson.data.r2Url ?? presignJson.data.cdnUrl;

  return {
    id: confirmJson.data.id,
    r2Url,
    width: dimensions.width,
    height: dimensions.height,
  };
}
