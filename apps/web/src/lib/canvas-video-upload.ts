/**
 * Canvas video upload — mirror of canvas-upload-handler.ts for video files.
 *
 * Drop/paste of .mp4 / .webm / .mov files on the tldraw canvas:
 *   1. Read video metadata (width, height, duration) via hidden <video>
 *   2. Create a tldraw video asset with `src: null` and register a blob: URL
 *      via editor.createTemporaryAssetPreview(assetId, file). tldraw's
 *      useImageOrVideoAsset hook renders the preview when asset.props.src is
 *      empty. This bypasses the asset schema's URL validator (which only
 *      allows http/https/data/asset protocols — blob: would throw).
 *   3. Kick off the R2 upload in the background via useAIStore.uploadVideo
 *   4. When the upload task completes, set asset.props.src to the CDN URL and
 *      flip meta.source from "uploading" to "uploaded"
 *
 * The "source: uploading" marker in meta hides FloatingActionBar and
 * FloatingToolbar while the upload is in flight — same contract as images.
 */

import { MAX_VIDEO_UPLOAD_SIZE } from "@repo/shared";
import type { Editor, TLAssetId, TLShapeId, VecLike } from "tldraw";
import { AssetRecordType, createShapeId } from "tldraw";
import { i18n } from "@/i18n";
import { requestCanvasSave } from "@/lib/canvas-events";
import { fitPlacedSize } from "@/lib/canvas-placement-size";
import { type ImageMeta, sanitizeMeta } from "@/lib/image-assets";
import { DEFAULT_VIDEO_PLACEHOLDER_BASE_SIZE } from "@/lib/placeholder-layout";
import { MAX_CONCURRENT_UPLOADS, type UploadTask } from "@/stores/upload-slice";
import { useAIStore } from "@/stores/use-ai-store";

export const ALLOWED_VIDEO_MIME = new Set<string>([
  "video/mp4",
  "video/webm",
  "video/quicktime", // .mov
]);

export interface VideoMetadata {
  width: number;
  height: number;
  duration: number;
}

/**
 * Read intrinsic width/height and duration from a video File via a hidden
 * <video> element. Uses preload="metadata" so we don't buffer the whole file.
 *
 * Rejects if the browser can't decode the file, if dimensions are zero, or if
 * duration is non-finite (e.g. some streaming webms report Infinity).
 */
export function readVideoMetadata(file: File): Promise<VideoMetadata> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => {
      const { videoWidth, videoHeight, duration } = video;
      URL.revokeObjectURL(url);
      if (!videoWidth || !videoHeight || !Number.isFinite(duration)) {
        reject(new Error(i18n.t("canvas:errors.readVideoMetadataFailed")));
        return;
      }
      resolve({ width: videoWidth, height: videoHeight, duration });
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(i18n.t("canvas:errors.readVideoMetadataFailed")));
    };
    video.src = url;
  });
}

/**
 * Handle a single video file dropped/pasted onto the canvas. Returns once the
 * placeholder shape is created — R2 upload continues in the background.
 */
export async function handleCanvasVideoUpload(
  editor: Editor,
  file: File,
  point: VecLike,
): Promise<void> {
  if (!ALLOWED_VIDEO_MIME.has(file.type)) {
    throw new Error(i18n.t("canvas:errors.uploadUnsupportedType"));
  }
  if (file.size > MAX_VIDEO_UPLOAD_SIZE) {
    throw new Error(
      i18n.t("canvas:errors.videoTooLarge", {
        maxMb: Math.round(MAX_VIDEO_UPLOAD_SIZE / (1024 * 1024)),
      }),
    );
  }

  const store = useAIStore.getState();
  if (!store.projectId) {
    throw new Error(i18n.t("canvas:errors.projectIdMissing"));
  }

  const meta = await readVideoMetadata(file);
  const placed = fitPlacedSize(
    { width: meta.width, height: meta.height },
    DEFAULT_VIDEO_PLACEHOLDER_BASE_SIZE,
  );

  const assetId: TLAssetId = AssetRecordType.createId();
  // Register the file as a temporary preview BEFORE creating the asset record.
  // tldraw returns the blob: objectURL and manages its lifetime (3 min TTL),
  // revoking it automatically. We keep our own handle too so the subscribe
  // cleanup path can release it early on cancel/completion.
  const objectUrl = editor.createTemporaryAssetPreview(assetId, file);
  editor.createAssets([
    {
      id: assetId,
      type: "video",
      typeName: "asset",
      props: {
        name: file.name,
        // src MUST stay null during placeholder phase — tldraw's asset schema
        // rejects blob: URLs. useImageOrVideoAsset falls back to
        // getTemporaryAssetPreview(assetId) when src is null, which is how the
        // placeholder frame actually renders.
        src: null,
        w: meta.width,
        h: meta.height,
        mimeType: file.type,
        isAnimated: true,
      },
      meta: {},
    },
  ]);

  const shapeId: TLShapeId = createShapeId();
  editor.createShape({
    id: shapeId,
    type: "video",
    x: point.x - placed.width / 2,
    y: point.y - placed.height / 2,
    props: {
      assetId,
      w: placed.width,
      h: placed.height,
    },
    meta: sanitizeMeta({
      source: "uploading",
      mediaType: "video",
      localPreviewUrl: objectUrl,
      originalFileName: file.name,
      originalWidth: meta.width,
      originalHeight: meta.height,
      duration: meta.duration,
    } satisfies Partial<ImageMeta>),
  });

  // Kick off the upload. We don't await — the subscription below handles the
  // result so the drop flow can finish synchronously.
  store.uploadVideo(file, shapeId, meta).catch(() => {
    // Errors surface via the failed-task state and UploadingOverlay's
    // retry/cancel UI. Nothing to do here.
  });

  // Find the taskId assigned synchronously inside uploadVideo → startUpload.
  const tasks = useAIStore.getState().uploadTasks;
  let taskId: string | undefined;
  for (const t of tasks.values()) {
    if (t.shapeId === shapeId && t.status === "uploading") {
      taskId = t.id;
      break;
    }
  }
  if (!taskId) {
    // Upload was rejected before a task record was created (concurrent cap).
    // Clean up the shape + asset so we don't leave a dangling placeholder.
    // tldraw revokes the temporary preview URL on its own 3-min timer.
    editor.deleteShape(shapeId);
    editor.deleteAssets([assetId]);
    throw new Error(
      i18n.t("canvas:errors.maxConcurrentUploads", { count: MAX_CONCURRENT_UPLOADS }),
    );
  }

  // Write the taskId back onto the shape meta so UploadingOverlay can find it.
  editor.updateShape({
    id: shapeId,
    type: "video",
    meta: sanitizeMeta({
      source: "uploading",
      mediaType: "video",
      uploadTaskId: taskId,
      localPreviewUrl: objectUrl,
      originalFileName: file.name,
      originalWidth: meta.width,
      originalHeight: meta.height,
      duration: meta.duration,
    } satisfies Partial<ImageMeta>),
  });

  subscribeToVideoTaskCompletion(editor, assetId, shapeId, taskId);
}

/**
 * Subscribes to the store until the task either completes (set CDN URL) or is
 * removed from the tasks map (user cancelled). Unsubscribes itself in both
 * cases. On "failed" status, does nothing — UploadingOverlay owns retry/cancel.
 * tldraw owns the blob: preview URL lifecycle (3-min TTL with auto-revoke).
 */
function subscribeToVideoTaskCompletion(
  editor: Editor,
  assetId: TLAssetId,
  shapeId: TLShapeId,
  taskId: string,
): void {
  const unsubscribe = useAIStore.subscribe((state, prevState) => {
    const task = state.uploadTasks.get(taskId);
    const prevTask = prevState.uploadTasks.get(taskId);
    if (prevTask && !task) {
      // Task was cancelled/deleted.
      unsubscribe();
      return;
    }
    if (!task) return;
    if (task.status === "completed" && task.r2Url && task.videoId) {
      swapVideoAssetSrc(editor, assetId, shapeId, task);
      unsubscribe();
    }
  });
}

function swapVideoAssetSrc(
  editor: Editor,
  assetId: TLAssetId,
  shapeId: TLShapeId,
  task: UploadTask,
): void {
  const asset = editor.getAsset(assetId);
  if (!asset || asset.type !== "video") {
    // Shape/asset may have been deleted; bail.
    return;
  }
  editor.updateAssets([
    {
      id: assetId,
      type: "video",
      props: {
        ...asset.props,
        src: task.r2Url!,
      },
    },
  ]);

  const shape = editor.getShape(shapeId);
  if (shape) {
    const prevMeta = shape.meta as ImageMeta | undefined;
    editor.updateShape({
      id: shapeId,
      type: "video",
      meta: sanitizeMeta({
        source: "uploaded",
        mediaType: "video",
        imageId: task.videoId, // ai_images.id — field name carries over from ImageMeta
        originalFileName: prevMeta?.originalFileName,
        originalWidth: prevMeta?.originalWidth,
        originalHeight: prevMeta?.originalHeight,
        duration: prevMeta?.duration ?? task.duration,
      } satisfies Partial<ImageMeta>),
    });
  }

  requestCanvasSave();
}
