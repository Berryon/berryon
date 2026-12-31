/**
 * Upload slice for AI store
 * Handles image + video upload state with direct R2 upload via presigned URLs.
 * Two parallel pipelines (runUploadPipeline for images, runVideoUploadPipeline
 * for videos) keep each path linear at the cost of some duplication.
 */

import type {
  AllowedVideoType,
  ConfirmUploadResponse,
  ConfirmVideoUploadResponse,
  PresignUploadResponse,
  PresignVideoUploadResponse,
} from "@repo/shared";
import type { StateCreator } from "zustand";
import { i18n } from "@/i18n";
import { ApiError, api } from "@/lib/api";
import { normalizeImageFile } from "@/lib/image-upload-file";
import { shrinkImageForUpload } from "@/lib/image-upload-shrink";
import { uploadErrorMessage } from "@/lib/upload-error-message";

// Maximum concurrent upload tasks (shared pool: image + video)
export const MAX_CONCURRENT_UPLOADS = 3;

function getImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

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

export interface VideoMetaInput {
  width: number;
  height: number;
  duration: number;
}

// Upload task info (unified for image + video)
export interface UploadTask {
  id: string;
  shapeId: string;
  file: File;
  fileName: string;
  fileSize: number;
  progress: number; // 0-100
  status: "uploading" | "completed" | "failed";
  error?: string;
  startedAt: number;
  mediaType: "image" | "video";
  // Result data (set on completion). Which id is populated depends on mediaType.
  r2Url?: string;
  imageId?: string; // mediaType === "image"
  uploadedSize?: { width: number; height: number };
  videoId?: string; // mediaType === "video"
  duration?: number; // mediaType === "video"
  // Retry input: stored on task so retry doesn't re-read video metadata.
  videoMeta?: VideoMetaInput;
}

export interface UploadSlice {
  uploadTasks: Map<string, UploadTask>;

  startUpload: (
    taskId: string,
    shapeId: string,
    file: File,
    mediaType: "image" | "video",
    videoMeta?: VideoMetaInput,
  ) => void;
  updateUploadProgress: (taskId: string, progress: number) => void;
  completeImageUpload: (
    taskId: string,
    r2Url: string,
    imageId: string,
    uploadedSize?: UploadTask["uploadedSize"],
  ) => void;
  completeVideoUpload: (taskId: string, r2Url: string, videoId: string, duration: number) => void;
  failUpload: (taskId: string, error: string) => void;
  retryUpload: (taskId: string) => Promise<ConfirmUploadResponse | ConfirmVideoUploadResponse>;
  cancelUpload: (taskId: string) => void;
  uploadImage: (file: File, shapeId: string) => Promise<ConfirmUploadResponse>;
  uploadVideo: (
    file: File,
    shapeId: string,
    videoMeta: VideoMetaInput,
  ) => Promise<ConfirmVideoUploadResponse>;
  getUploadTask: (taskId: string) => UploadTask | undefined;
}

// Dependency: projectId getter from main store
interface UploadSliceDeps {
  projectId: string | null;
}

function computeUploadingCount(tasks: Map<string, UploadTask>): number {
  return Array.from(tasks.values()).filter((t) => t.status === "uploading").length;
}

function computeHasFailedUploads(tasks: Map<string, UploadTask>): boolean {
  return Array.from(tasks.values()).some((t) => t.status === "failed");
}

function computeCanStartNewUpload(tasks: Map<string, UploadTask>): boolean {
  return computeUploadingCount(tasks) < MAX_CONCURRENT_UPLOADS;
}

export const selectUploadingCount = (state: { uploadTasks: Map<string, UploadTask> }) =>
  computeUploadingCount(state.uploadTasks);

export const selectHasFailedUploads = (state: { uploadTasks: Map<string, UploadTask> }) =>
  computeHasFailedUploads(state.uploadTasks);

export const selectCanStartNewUpload = (state: { uploadTasks: Map<string, UploadTask> }) =>
  computeCanStartNewUpload(state.uploadTasks);

/**
 * Image upload pipeline: presign → PUT R2 → confirm.
 */
async function runUploadPipeline(
  get: () => UploadSlice & UploadSliceDeps,
  taskId: string,
): Promise<ConfirmUploadResponse> {
  const task = get().uploadTasks.get(taskId);
  if (!task) {
    throw new Error(i18n.t("canvas:errors.uploadFailed"));
  }
  const { projectId } = get();
  if (!projectId) {
    throw new Error(i18n.t("canvas:errors.projectIdMissing"));
  }
  try {
    const original = await normalizeImageFile(task.file);
    if (!original) {
      throw new Error(i18n.t("canvas:errors.uploadUnsupportedType"));
    }
    const file = await shrinkImageForUpload(original);
    const dimensions = await getImageDimensions(file);
    get().updateUploadProgress(taskId, 10);

    const presignRes = await api.api["ai-images"].presign.$post({
      json: {
        projectId,
        filename: file.name,
        contentType: file.type as
          | "image/png"
          | "image/jpeg"
          | "image/jpg"
          | "image/webp"
          | "image/gif",
        fileSize: file.size,
        width: dimensions.width,
        height: dimensions.height,
      },
    });

    const presignJson = await presignRes.json();
    if (!presignJson.success) {
      const error = (presignJson as { error?: { code?: string; message?: string } }).error;
      throw new Error(uploadErrorMessage(error, "canvas:errors.presignUploadFailed"));
    }
    const presignData = presignJson.data as PresignUploadResponse;

    get().updateUploadProgress(taskId, 30);

    const uploadRes = await fetch(presignData.uploadUrl, {
      method: "PUT",
      body: file,
      headers: { "Content-Type": file.type },
    });

    if (!uploadRes.ok) {
      throw new Error(i18n.t("canvas:errors.uploadStorageFailed", { status: uploadRes.status }));
    }

    get().updateUploadProgress(taskId, 80);

    const confirmRes = await api.api["ai-images"].presign.confirm.$post({
      json: {
        projectId,
        key: presignData.key,
        filename: file.name,
        contentType: file.type as
          | "image/png"
          | "image/jpeg"
          | "image/jpg"
          | "image/webp"
          | "image/gif",
        fileSize: file.size,
        width: dimensions.width,
        height: dimensions.height,
      },
    });

    const confirmJson = await confirmRes.json();
    if (!confirmJson.success) {
      const error = (confirmJson as { error?: { code?: string; message?: string } }).error;
      throw new Error(uploadErrorMessage(error, "canvas:errors.confirmUploadFailed"));
    }
    const data = confirmJson.data as ConfirmUploadResponse;

    get().completeImageUpload(taskId, data.r2Url, data.id, dimensions);
    return data;
  } catch (error) {
    const errorMessage =
      error instanceof ApiError
        ? error.message
        : error instanceof Error
          ? error.message
          : i18n.t("canvas:errors.uploadFailed");

    get().failUpload(taskId, errorMessage);
    throw new Error(errorMessage);
  }
}

/**
 * Video upload pipeline: presign → PUT R2 → confirm.
 * Parallel to runUploadPipeline; deliberately not generalized.
 */
async function runVideoUploadPipeline(
  get: () => UploadSlice & UploadSliceDeps,
  taskId: string,
  videoMeta: VideoMetaInput,
): Promise<ConfirmVideoUploadResponse> {
  const task = get().uploadTasks.get(taskId);
  if (!task) {
    throw new Error(i18n.t("canvas:errors.uploadFailed"));
  }
  const { projectId } = get();
  if (!projectId) {
    throw new Error(i18n.t("canvas:errors.projectIdMissing"));
  }
  const { file } = task;

  try {
    get().updateUploadProgress(taskId, 10);

    const presignRes = await api.api["ai-videos"].presign.$post({
      json: {
        projectId,
        filename: file.name,
        contentType: file.type as AllowedVideoType,
        fileSize: file.size,
        width: videoMeta.width,
        height: videoMeta.height,
        duration: videoMeta.duration,
      },
    });

    const presignJson = await presignRes.json();
    if (!presignJson.success) {
      const error = (presignJson as { error?: { code?: string; message?: string } }).error;
      throw new Error(uploadErrorMessage(error, "canvas:errors.presignUploadFailed"));
    }
    const presignData = presignJson.data as PresignVideoUploadResponse;

    get().updateUploadProgress(taskId, 30);

    const uploadRes = await fetch(presignData.uploadUrl, {
      method: "PUT",
      body: file,
      headers: { "Content-Type": file.type },
    });

    if (!uploadRes.ok) {
      throw new Error(i18n.t("canvas:errors.uploadStorageFailed", { status: uploadRes.status }));
    }

    get().updateUploadProgress(taskId, 80);

    const confirmRes = await api.api["ai-videos"].presign.confirm.$post({
      json: {
        projectId,
        key: presignData.key,
        filename: file.name,
        contentType: file.type as AllowedVideoType,
        fileSize: file.size,
        width: videoMeta.width,
        height: videoMeta.height,
        duration: videoMeta.duration,
      },
    });

    const confirmJson = await confirmRes.json();
    if (!confirmJson.success) {
      const error = (confirmJson as { error?: { code?: string; message?: string } }).error;
      throw new Error(uploadErrorMessage(error, "canvas:errors.confirmUploadFailed"));
    }
    const data = confirmJson.data as ConfirmVideoUploadResponse;

    get().completeVideoUpload(taskId, data.r2Url, data.id, data.duration);
    return data;
  } catch (error) {
    const errorMessage =
      error instanceof ApiError
        ? error.message
        : error instanceof Error
          ? error.message
          : i18n.t("canvas:errors.uploadFailed");

    get().failUpload(taskId, errorMessage);
    throw new Error(errorMessage);
  }
}

export const createUploadSlice: StateCreator<UploadSlice & UploadSliceDeps, [], [], UploadSlice> = (
  set,
  get,
) => ({
  uploadTasks: new Map(),

  startUpload: (
    taskId: string,
    shapeId: string,
    file: File,
    mediaType: "image" | "video",
    videoMeta?: VideoMetaInput,
  ) => {
    const task: UploadTask = {
      id: taskId,
      shapeId,
      file,
      fileName: file.name,
      fileSize: file.size,
      progress: 0,
      status: "uploading",
      startedAt: Date.now(),
      mediaType,
      videoMeta,
    };

    set((state) => {
      const newTasks = new Map(state.uploadTasks);
      newTasks.set(taskId, task);
      return { uploadTasks: newTasks };
    });
  },

  updateUploadProgress: (taskId: string, progress: number) => {
    set((state) => {
      const task = state.uploadTasks.get(taskId);
      if (!task) return state;

      const newTasks = new Map(state.uploadTasks);
      newTasks.set(taskId, { ...task, progress });
      return { uploadTasks: newTasks };
    });
  },

  completeImageUpload: (taskId, r2Url, imageId, uploadedSize) => {
    set((state) => {
      const task = state.uploadTasks.get(taskId);
      if (!task) return state;

      const newTasks = new Map(state.uploadTasks);
      newTasks.set(taskId, {
        ...task,
        status: "completed",
        progress: 100,
        r2Url,
        imageId,
        uploadedSize,
      });
      return { uploadTasks: newTasks };
    });
  },

  completeVideoUpload: (taskId: string, r2Url: string, videoId: string, duration: number) => {
    set((state) => {
      const task = state.uploadTasks.get(taskId);
      if (!task) return state;

      const newTasks = new Map(state.uploadTasks);
      newTasks.set(taskId, {
        ...task,
        status: "completed",
        progress: 100,
        r2Url,
        videoId,
        duration,
      });
      return { uploadTasks: newTasks };
    });
  },

  failUpload: (taskId: string, error: string) => {
    set((state) => {
      const task = state.uploadTasks.get(taskId);
      if (!task) return state;

      const newTasks = new Map(state.uploadTasks);
      newTasks.set(taskId, {
        ...task,
        status: "failed",
        error,
      });
      return { uploadTasks: newTasks };
    });
  },

  retryUpload: async (taskId: string) => {
    const task = get().uploadTasks.get(taskId);
    if (task?.status !== "failed") {
      throw new Error(i18n.t("canvas:errors.retryUploadUnavailable"));
    }

    // Reset task in place — shape.meta.uploadTaskId still points here
    set((state) => {
      const newTasks = new Map(state.uploadTasks);
      newTasks.set(taskId, {
        ...task,
        status: "uploading",
        progress: 0,
        error: undefined,
      });
      return { uploadTasks: newTasks };
    });

    if (task.mediaType === "video") {
      if (!task.videoMeta) {
        // Should not happen: videoMeta is always stored for video tasks at startUpload time.
        get().failUpload(taskId, i18n.t("canvas:errors.uploadFailed"));
        throw new Error(i18n.t("canvas:errors.uploadFailed"));
      }
      return runVideoUploadPipeline(get, taskId, task.videoMeta);
    }
    return runUploadPipeline(get, taskId);
  },

  cancelUpload: (taskId: string) => {
    set((state) => {
      const newTasks = new Map(state.uploadTasks);
      newTasks.delete(taskId);
      return { uploadTasks: newTasks };
    });
  },

  uploadImage: async (file: File, shapeId: string) => {
    const { projectId, uploadTasks } = get();

    if (!projectId) {
      throw new Error(i18n.t("canvas:errors.projectIdMissing"));
    }

    if (!computeCanStartNewUpload(uploadTasks)) {
      throw new Error(
        i18n.t("canvas:errors.maxConcurrentUploads", { count: MAX_CONCURRENT_UPLOADS }),
      );
    }

    const taskId = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    get().startUpload(taskId, shapeId, file, "image");

    return runUploadPipeline(get, taskId);
  },

  uploadVideo: async (file: File, shapeId: string, videoMeta: VideoMetaInput) => {
    const { projectId, uploadTasks } = get();

    if (!projectId) {
      throw new Error(i18n.t("canvas:errors.projectIdMissing"));
    }

    if (!computeCanStartNewUpload(uploadTasks)) {
      throw new Error(
        i18n.t("canvas:errors.maxConcurrentUploads", { count: MAX_CONCURRENT_UPLOADS }),
      );
    }

    const taskId = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    get().startUpload(taskId, shapeId, file, "video", videoMeta);

    return runVideoUploadPipeline(get, taskId, videoMeta);
  },

  getUploadTask: (taskId: string) => {
    return get().uploadTasks.get(taskId);
  },
});
