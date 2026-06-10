import { api } from "@/lib/api";
import { uploadErrorMessage } from "@/lib/upload-error-message";
import {
  ALLOWED_ASSET_MEDIA_TYPES,
  MAX_ASSET_IMAGE_SIZE,
  MAX_ASSET_VIDEO_SIZE,
} from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

type UploadedAsset = {
  id: string;
  r2Url?: string | null;
  type: string;
  title: string;
};

interface UseAssetUploadOptions {
  accept?: string;
  onUploaded?: (asset: UploadedAsset) => void | Promise<void>;
}

function getImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image(); // cdn-image-ok: src is a local blob: URL from File, not a CDN URL
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

function getVideoMeta(file: File): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      resolve({
        width: video.videoWidth,
        height: video.videoHeight,
        duration: Math.round(video.duration),
      });
      URL.revokeObjectURL(video.src);
    };
    video.onerror = reject;
    video.src = URL.createObjectURL(file);
  });
}

/**
 * Hook that provides upload logic + a hidden input element ref.
 * Renders nothing — call `openFilePicker()` to trigger the file chooser.
 */
export function useAssetUpload(options?: UseAssetUploadOptions) {
  const { t } = useTranslation("assets");
  const inputRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();

  const handleFiles = useCallback(
    async (files: FileList) => {
      for (const file of Array.from(files)) {
        const isVideo = file.type.startsWith("video/");
        const maxSize = isVideo ? MAX_ASSET_VIDEO_SIZE : MAX_ASSET_IMAGE_SIZE;

        if (file.size > maxSize) {
          toast.error(`${file.name}: file too large (max ${Math.round(maxSize / 1024 / 1024)}MB)`);
          continue;
        }

        try {
          const presignRes = await api.api.assets.presign.$post({
            json: {
              contentType: file.type as (typeof ALLOWED_ASSET_MEDIA_TYPES)[number],
              fileSize: file.size,
              filename: file.name,
            },
          });
          const presignJson = await presignRes.json();
          if (!presignJson.success) {
            const error = (presignJson as { error?: { code?: string; message?: string } }).error;
            throw new Error(uploadErrorMessage(error, "canvas:errors.presignUploadFailed"));
          }
          const presignData = presignJson.data;

          await fetch(presignData.uploadUrl, {
            method: "PUT",
            body: file,
            headers: { "Content-Type": file.type },
          });

          let width = 0;
          let height = 0;
          let duration: number | undefined;

          if (isVideo) {
            const meta = await getVideoMeta(file);
            width = meta.width;
            height = meta.height;
            duration = meta.duration;
          } else {
            const dims = await getImageDimensions(file);
            width = dims.width;
            height = dims.height;
          }

          const confirmRes = await api.api.assets.presign.confirm.$post({
            json: {
              key: presignData.key,
              filename: file.name,
              contentType: file.type as (typeof ALLOWED_ASSET_MEDIA_TYPES)[number],
              fileSize: file.size,
              width,
              height,
              duration,
            },
          });
          const confirmJson = await confirmRes.json();
          if (!confirmJson.success) {
            const error = (confirmJson as { error?: { code?: string; message?: string } }).error;
            throw new Error(uploadErrorMessage(error, "canvas:errors.confirmUploadFailed"));
          }

          await options?.onUploaded?.(confirmJson.data as UploadedAsset);
          toast.success(t("toast.uploaded"));
        } catch (err) {
          toast.error(err instanceof Error ? err.message : `Failed to upload ${file.name}`);
        }
      }

      qc.invalidateQueries({ queryKey: ["assets"] });
      qc.invalidateQueries({ queryKey: ["asset-usage"] });
    },
    [qc, options, t],
  );

  const openFilePicker = useCallback(() => {
    inputRef.current?.click();
  }, []);

  return { handleFiles, openFilePicker, inputRef, accept: options?.accept };
}

/**
 * Invisible file input that wires up to the useAssetUpload hook's inputRef.
 * Render once inside the dialog tree.
 */
export function AssetUploadInput({
  inputRef,
  handleFiles,
  accept,
}: {
  inputRef: React.RefObject<HTMLInputElement> | React.MutableRefObject<HTMLInputElement | null>;
  handleFiles: (files: FileList) => void;
  accept?: string;
}) {
  const acceptedTypes = accept ?? ALLOWED_ASSET_MEDIA_TYPES.join(",");

  return (
    <input
      ref={inputRef}
      type="file"
      className="hidden"
      accept={acceptedTypes}
      multiple
      onChange={(e) => {
        if (e.target.files) handleFiles(e.target.files);
        e.target.value = "";
      }}
    />
  );
}

/**
 * @deprecated Use useAssetUpload() + AssetUploadInput instead.
 * Kept for backward-compat during migration.
 */
export function AssetUpload() {
  const { t } = useTranslation("assets");
  const { handleFiles, openFilePicker, inputRef } = useAssetUpload();
  const accept = ALLOWED_ASSET_MEDIA_TYPES.join(",");

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={accept}
        multiple
        onChange={(e) => {
          if (e.target.files) handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent"
        onClick={openFilePicker}
      >
        {t("dialog.upload")}
      </button>
    </>
  );
}
