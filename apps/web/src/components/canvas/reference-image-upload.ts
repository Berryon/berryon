import type { ConfirmUpload, ConfirmUploadResponse, PresignUploadResponse } from "@repo/shared";
import { i18n } from "@/i18n";
import { generateNameFromFileName } from "@/lib/card-name-utils";
import { normalizeImageFile } from "@/lib/image-upload-file";
import { shrinkImageForUpload } from "@/lib/image-upload-shrink";
import { klingLongImageFileIssue } from "@/lib/kling-long-image-request";
import type { RefImage } from "./reference-image-stack";

type ReferenceImageContentType = ConfirmUpload["contentType"];

interface ImageDimensions {
  width: number;
  height: number;
}

interface PresignReferenceImageInput {
  projectId: string;
  filename: string;
  contentType: ReferenceImageContentType;
  fileSize: number;
  width: number;
  height: number;
}

interface ConfirmReferenceImageInput extends PresignReferenceImageInput {
  key: string;
}

interface UploadReferenceImageOptions {
  projectId: string;
  file: File;
  /** Reject files Kling Image 4.0 Long Image cannot use as references. */
  klingLongImage?: boolean;
  shrink?: boolean;
}

interface UploadReferenceImageRefsOptions {
  projectId: string;
  refs: readonly RefImage[];
  updateRefs: (updater: (refs: RefImage[]) => RefImage[]) => void;
  onError: (error: unknown) => void;
  klingLongImage?: boolean;
}

export interface UploadReferenceImageDeps {
  readDimensions: (file: File) => Promise<ImageDimensions>;
  presign: (payload: PresignReferenceImageInput) => Promise<PresignUploadResponse>;
  putFile: (uploadUrl: string, file: File) => Promise<void>;
  confirm: (payload: ConfirmReferenceImageInput) => Promise<ConfirmUploadResponse>;
}

function readReferenceImageDimensions(file: File): Promise<ImageDimensions> {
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

const defaultReferenceImageUploadDeps: UploadReferenceImageDeps = {
  readDimensions: readReferenceImageDimensions,
  presign: async (payload) => {
    const { api } = await import("@/lib/api");
    const { uploadErrorMessage } = await import("@/lib/upload-error-message");
    const presignRes = await api.api["ai-images"].presign.$post({ json: payload });
    const presignJson = await presignRes.json();
    if (!presignJson.success) {
      const error = (presignJson as { error?: { code?: string; message?: string } }).error;
      throw new Error(uploadErrorMessage(error, "canvas:errors.presignUploadFailed"));
    }
    return presignJson.data as PresignUploadResponse;
  },
  putFile: async (uploadUrl, file) => {
    const uploadRes = await fetch(uploadUrl, {
      method: "PUT",
      body: file,
      headers: { "Content-Type": file.type },
    });
    if (!uploadRes.ok) {
      throw new Error(i18n.t("canvas:errors.uploadStorageFailed", { status: uploadRes.status }));
    }
  },
  confirm: async (payload) => {
    const { api } = await import("@/lib/api");
    const { uploadErrorMessage } = await import("@/lib/upload-error-message");
    const confirmRes = await api.api["ai-images"].presign.confirm.$post({ json: payload });
    const confirmJson = await confirmRes.json();
    if (!confirmJson.success) {
      const error = (confirmJson as { error?: { code?: string; message?: string } }).error;
      throw new Error(uploadErrorMessage(error, "canvas:errors.confirmUploadFailed"));
    }
    return confirmJson.data as ConfirmUploadResponse;
  },
};

export async function uploadReferenceImageFile(
  { projectId, file, klingLongImage = false, shrink = false }: UploadReferenceImageOptions,
  deps: UploadReferenceImageDeps = defaultReferenceImageUploadDeps,
): Promise<ConfirmUploadResponse> {
  const normalizedFile = await normalizeImageFile(file);
  if (!normalizedFile) {
    throw new Error(i18n.t("canvas:errors.uploadUnsupportedType"));
  }
  file = shrink && !klingLongImage ? await shrinkImageForUpload(normalizedFile) : normalizedFile;
  const dimensions = await deps.readDimensions(file);
  if (klingLongImage) {
    const message = klingLongImageFileIssue({
      mimeType: file.type,
      fileSize: file.size,
      width: dimensions.width,
      height: dimensions.height,
    });
    if (message) throw new Error(message);
  }
  const uploadInput = {
    projectId,
    filename: file.name,
    contentType: file.type as ReferenceImageContentType,
    fileSize: file.size,
    width: dimensions.width,
    height: dimensions.height,
  };
  const presign = await deps.presign(uploadInput);

  await deps.putFile(presign.uploadUrl, file);

  return deps.confirm({
    ...uploadInput,
    key: presign.key,
  });
}

export function applyReferenceImageUpload(
  ref: RefImage,
  uploaded: Pick<ConfirmUploadResponse, "r2Url">,
): RefImage {
  const { file: _file, ...rest } = ref;
  return {
    ...rest,
    src: uploaded.r2Url,
    uploadedSrc: uploaded.r2Url,
    status: "ready",
  };
}

export function createUploadingReferenceImage(file: File, index = 0): RefImage {
  const id = `upload-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    src: URL.createObjectURL(file),
    name: generateNameFromFileName(file.name, file.name),
    file,
    locked: false,
    status: "uploading",
  };
}

export function uploadReferenceImageRefs({
  projectId,
  refs,
  updateRefs,
  onError,
  klingLongImage,
}: UploadReferenceImageRefsOptions): void {
  for (const ref of refs) {
    if (!ref.file) continue;
    void uploadReferenceImageFile({ projectId, file: ref.file, klingLongImage, shrink: true })
      .then((uploaded) => {
        updateRefs((prev) =>
          prev.map((item) =>
            item.id === ref.id ? applyReferenceImageUpload(item, uploaded) : item,
          ),
        );
        URL.revokeObjectURL(ref.src);
      })
      .catch((error) => {
        updateRefs((prev) =>
          prev.map((item) => (item.id === ref.id ? { ...item, status: "failed" } : item)),
        );
        onError(error);
      });
  }
}
