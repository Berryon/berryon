import { UploadSimpleIcon } from "@phosphor-icons/react";
import {
  ALLOWED_ASSET_MEDIA_TYPES,
  MAX_ASSET_AUDIO_SIZE,
  MAX_ASSET_IMAGE_SIZE,
  MAX_ASSET_VIDEO_SIZE,
} from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { type DragEventHandler, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { i18n } from "@/i18n";
import { ApiError, api, quietApi } from "@/lib/api";
import { hashAssetContent } from "@/lib/asset-content-hash";
import { normalizeImageFile } from "@/lib/image-upload-file";
import { shrinkImageForUpload } from "@/lib/image-upload-shrink";
import { uploadErrorMessage } from "@/lib/upload-error-message";
import {
  addUploadFailure,
  clearUploadFailures,
  createEmptyUploadFailures,
  selectRetryableUploadFailures,
} from "@/lib/upload-failures";
import { cn } from "@/lib/utils";
import {
  type AssetUploadBatch,
  type AssetUploadProgress,
  createAssetUploadGuard,
} from "./asset-upload-guard";
import { putAssetFile } from "./asset-upload-request";

type UploadedAsset = {
  id: string;
  r2Url?: string | null;
  type: string;
  title: string;
  width?: number | null;
  height?: number | null;
  duration?: number;
};

interface UseAssetUploadOptions {
  accept?: string;
  scopeKey?: string | null;
  /** Upload into a team library instead of the caller's personal library. */
  teamId?: string;
  onUploaded?: (
    asset: UploadedAsset,
    meta: { deduplicated: boolean; file: File },
  ) => void | Promise<void>;
  queue?: boolean;
  shrinkImages?: boolean;
  onSettled?: (file: File) => void;
  /** i18n fallback key used when a transport error has no server message. */
  fallbackErrorKey?: string;
}

export function fileMatchesAccept(file: Pick<File, "name" | "type">, accept?: string): boolean {
  if (
    !ALLOWED_ASSET_MEDIA_TYPES.includes(file.type as (typeof ALLOWED_ASSET_MEDIA_TYPES)[number])
  ) {
    return false;
  }
  if (!accept) return true;
  return accept.split(",").some((value) => {
    const rule = value.trim().toLowerCase();
    if (rule.endsWith("/*")) return file.type.toLowerCase().startsWith(rule.slice(0, -1));
    if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule);
    return file.type.toLowerCase() === rule;
  });
}

function isFileDrag(types: readonly string[]): boolean {
  return types.includes("Files");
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

function getAudioDuration(file: File): Promise<number | undefined> {
  return new Promise((resolve) => {
    const audio = document.createElement("audio");
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      const seconds = Number.isFinite(audio.duration) ? audio.duration : 0;
      URL.revokeObjectURL(audio.src);
      resolve(seconds > 0 ? seconds : undefined);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(audio.src);
      resolve(undefined);
    };
    audio.src = URL.createObjectURL(file);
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
        duration: video.duration,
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
  // Preload the canvas error namespace: /flows shows these upload toasts without mounting
  // the canvas page, and i18next only loads namespaces named in a useTranslation call.
  const { t } = useTranslation(["assets", "canvas"]);
  const inputRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const [guard] = useState(createAssetUploadGuard);
  guard.sync(options?.scopeKey);
  const [uploadState, setUploadState] = useState<{
    batch: AssetUploadBatch;
    progress: Readonly<AssetUploadProgress>;
  } | null>(null);
  const [uploadFailures, setUploadFailures] = useState(createEmptyUploadFailures);
  const retryAccept = useRef<string | undefined>(undefined);
  useEffect(() => {
    guard.mount();
    return () => guard.unmount();
  }, [guard]);

  const uploadFiles = useCallback(
    async (files: File[], batchAccept?: string) => {
      const items = files.map((file) => ({ file, accept: batchAccept }));
      const running = options?.queue ? guard.append(options.scopeKey, items) : null;
      if (running) {
        setUploadState({ batch: running, progress: guard.progress(running) });
        return;
      }
      const batch = guard.start(options?.scopeKey, items);
      if (!batch) return;
      retryAccept.current = batchAccept;
      const uploadApi = options?.scopeKey === undefined ? api : quietApi;
      let attemptedUpload = false;
      setUploadState({ batch, progress: guard.progress(batch) });
      // Every round starts clean; only this round's catch failures are retryable afterwards.
      setUploadFailures(clearUploadFailures());
      const failures: File[] = [];
      try {
        for (const { file: inputFile, accept: itemAccept } of batch.items) {
          if (!guard.isCurrent(batch)) return;
          try {
            const image = await normalizeImageFile(inputFile);
            if (!guard.isCurrent(batch)) return;
            const shrunk = image && options?.shrinkImages && (await shrinkImageForUpload(image));
            if (!guard.isCurrent(batch)) return;
            const file = shrunk || image || inputFile;
            if (!image && !file.type.startsWith("video/") && !file.type.startsWith("audio/")) {
              throw new Error(i18n.t("canvas:errors.uploadUnsupportedType"));
            }
            // A replacement target may narrow the surface allowlist for this batch only.
            if (
              !fileMatchesAccept(file, options?.accept) ||
              (itemAccept && !fileMatchesAccept(file, itemAccept))
            ) {
              toast.error(`${file.name}: ${i18n.t("canvas:errors.uploadUnsupportedType")}`);
              continue;
            }
            const isVideo = file.type.startsWith("video/");
            const isAudio = file.type.startsWith("audio/");
            const maxSize = isAudio
              ? MAX_ASSET_AUDIO_SIZE
              : isVideo
                ? MAX_ASSET_VIDEO_SIZE
                : MAX_ASSET_IMAGE_SIZE;

            if (file.size > maxSize) {
              toast.error(
                `${file.name}: ${i18n.t("canvas:errors.uploadFileTooLargeMax", {
                  maxMb: Math.round(maxSize / 1024 / 1024),
                })}`,
              );
              continue;
            }

            if (!guard.isCurrent(batch)) return;
            // Overlap SHA-256 content hashing with presign + PUT so large files do not block presign.
            const hashPromise = hashAssetContent(file);
            attemptedUpload = true;
            const presignRes = await uploadApi.api.assets.presign.$post({
              json: {
                ...(options?.teamId ? { teamId: options.teamId } : {}),
                contentType: file.type as (typeof ALLOWED_ASSET_MEDIA_TYPES)[number],
                fileSize: file.size,
                filename: file.name,
              },
            });
            if (!guard.isCurrent(batch)) return;
            const presignJson = await presignRes.json();
            if (!guard.isCurrent(batch)) return;
            if (!presignJson.success) {
              const error = (presignJson as { error?: { code?: string; message?: string } }).error;
              throw new Error(
                uploadErrorMessage(
                  error,
                  options?.fallbackErrorKey ?? "canvas:errors.presignUploadFailed",
                ),
              );
            }
            const presignData = presignJson.data;

            if (!guard.isCurrent(batch)) return;
            const uploadResponse = await putAssetFile(presignData.uploadUrl, file, {
              signal: batch.controller.signal,
              onSent: (share) => {
                const progress = guard.send(batch, share);
                if (progress) setUploadState({ batch, progress });
              },
            });
            if (!guard.isCurrent(batch)) return;
            if (!uploadResponse.ok) {
              throw new Error(uploadErrorMessage(undefined, "canvas:errors.uploadFailed"));
            }

            let width: number | undefined;
            let height: number | undefined;
            let duration: number | undefined;

            if (isAudio) {
              if (!guard.isCurrent(batch)) return;
              duration = await getAudioDuration(file);
              if (!guard.isCurrent(batch)) return;
            } else if (isVideo) {
              if (!guard.isCurrent(batch)) return;
              const meta = await getVideoMeta(file);
              if (!guard.isCurrent(batch)) return;
              width = meta.width;
              height = meta.height;
              duration = meta.duration;
            } else {
              if (!guard.isCurrent(batch)) return;
              const dims = await getImageDimensions(file);
              if (!guard.isCurrent(batch)) return;
              width = dims.width;
              height = dims.height;
            }

            const contentHash = await hashPromise;
            if (!guard.isCurrent(batch)) return;
            const confirmRes = await uploadApi.api.assets.presign.confirm.$post({
              json: {
                ...(options?.teamId ? { teamId: options.teamId } : {}),
                key: presignData.key,
                filename: file.name,
                contentType: file.type as (typeof ALLOWED_ASSET_MEDIA_TYPES)[number],
                fileSize: file.size,
                width,
                height,
                // The asset API stores whole seconds. Keep precise metadata for node references.
                duration: duration ? Math.max(1, Math.round(duration)) : undefined,
                ...(contentHash ? { contentHash } : {}),
              },
            });
            if (!guard.isCurrent(batch)) return;
            const confirmJson = await confirmRes.json();
            if (!guard.isCurrent(batch)) return;
            if (!confirmJson.success) {
              const error = (confirmJson as { error?: { code?: string; message?: string } }).error;
              throw new Error(
                uploadErrorMessage(
                  error,
                  options?.fallbackErrorKey ?? "canvas:errors.confirmUploadFailed",
                ),
              );
            }

            if (!guard.isCurrent(batch)) return;
            const deduplicated =
              !!confirmJson.data &&
              (confirmJson.data as { deduplicated?: unknown }).deduplicated === true;
            await options?.onUploaded?.(
              { ...confirmJson.data, width, height, duration },
              { deduplicated, file: inputFile },
            );
            if (!guard.isCurrent(batch)) return;
            if (deduplicated) toast.info(i18n.t("nodeFlow:library.uploadDeduplicated"));
            else toast.success(t("toast.uploaded"));
          } catch (err) {
            if (!guard.isCurrent(batch)) return;
            failures.push(inputFile);
            let error: { code?: string; message?: string } | undefined;
            if (err instanceof ApiError) error = err;
            else if (err instanceof Error && err.message !== "Failed to fetch") error = err;
            const message = uploadErrorMessage(
              error,
              options?.fallbackErrorKey ?? "canvas:errors.uploadFailed",
            );
            toast.error(options?.queue ? `${inputFile.name}: ${message}` : message);
          } finally {
            options?.onSettled?.(inputFile);
            const progress = guard.complete(batch);
            if (progress) setUploadState({ batch, progress });
          }
        }

        if (!guard.isCurrent(batch)) return;
        if (attemptedUpload) {
          qc.invalidateQueries({ queryKey: ["assets"] });
          qc.invalidateQueries({ queryKey: ["asset-usage"] });
        }
        setUploadFailures(
          failures.reduce(
            (state, file) => addUploadFailure(state, file),
            createEmptyUploadFailures(),
          ),
        );
      } finally {
        if (guard.isCurrent(batch)) {
          guard.finish(batch);
          setUploadState(null);
        } else if (batch.cancelled && attemptedUpload) {
          qc.invalidateQueries({ queryKey: ["assets"] });
          qc.invalidateQueries({ queryKey: ["asset-usage"] });
        }
      }
    },
    [guard, qc, options, t],
  );

  const handleFiles = useCallback(
    async (files: ArrayLike<File>, batchAccept?: string) =>
      uploadFiles(Array.from(files), batchAccept),
    [uploadFiles],
  );

  const openFilePicker = useCallback(() => {
    if (guard.canStart(options?.scopeKey, options?.queue)) inputRef.current?.click();
  }, [guard, options?.scopeKey, options?.queue]);

  const cancelUpload = useCallback(() => {
    guard.cancel();
    setUploadState(null);
  }, [guard]);

  const isUploading = uploadState !== null && guard.isCurrent(uploadState.batch);
  const uploadProgress = isUploading ? uploadState.progress : null;
  const failedFiles = [...uploadFailures.files];
  const retryFailed = useCallback(() => {
    const files = selectRetryableUploadFailures(uploadFailures, isUploading);
    if (files.length === 0) return;
    void uploadFiles(files, retryAccept.current);
  }, [uploadFailures, isUploading, uploadFiles]);
  return {
    handleFiles,
    openFilePicker,
    inputRef,
    accept: options?.accept,
    isUploading,
    uploadProgress,
    cancelUpload,
    failedFiles,
    retryFailed,
  };
}

export function useAssetDropZone({
  handleFiles,
  disabled = false,
}: {
  handleFiles: (files: FileList) => void | Promise<void>;
  disabled?: boolean;
}) {
  const dragDepth = useRef(0);
  const [isDragging, setIsDragging] = useState(false);

  const onDragEnter: DragEventHandler<HTMLElement> = useCallback(
    (event) => {
      if (!isFileDrag(event.dataTransfer.types)) return;
      event.preventDefault();
      dragDepth.current += 1;
      if (!disabled) setIsDragging(true);
    },
    [disabled],
  );
  const onDragOver: DragEventHandler<HTMLElement> = useCallback((event) => {
    if (!isFileDrag(event.dataTransfer.types)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }, []);
  const onDragLeave: DragEventHandler<HTMLElement> = useCallback((event) => {
    if (!isFileDrag(event.dataTransfer.types)) return;
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  }, []);
  const onDrop: DragEventHandler<HTMLElement> = useCallback(
    (event) => {
      if (!isFileDrag(event.dataTransfer.types)) return;
      event.preventDefault();
      dragDepth.current = 0;
      setIsDragging(false);
      if (!disabled && event.dataTransfer.files.length > 0) {
        void handleFiles(event.dataTransfer.files);
      }
    },
    [disabled, handleFiles],
  );

  return {
    isDragging,
    dropZoneProps: { onDragEnter, onDragOver, onDragLeave, onDrop },
  };
}

export function AssetDropOverlay({
  visible,
  label,
  className,
}: {
  visible: boolean;
  label: string;
  className?: string;
}) {
  if (!visible) return null;
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-ring bg-background/95 text-sm font-medium text-foreground shadow-xs backdrop-blur-xs",
        className,
      )}
    >
      <UploadSimpleIcon className="h-5 w-5 text-muted-foreground" />
      {label}
    </div>
  );
}

/**
 * Invisible file input that wires up to the useAssetUpload hook's inputRef.
 * Render once inside the dialog tree.
 */
export function AssetUploadInput({
  inputRef,
  handleFiles,
  accept,
  multiple = true,
}: {
  inputRef: React.RefObject<HTMLInputElement> | React.MutableRefObject<HTMLInputElement | null>;
  handleFiles: (files: FileList) => void;
  accept?: string;
  multiple?: boolean;
}) {
  const acceptedTypes = accept ?? ALLOWED_ASSET_MEDIA_TYPES.join(",");

  return (
    <input
      ref={inputRef}
      type="file"
      className="hidden"
      accept={acceptedTypes}
      multiple={multiple}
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
