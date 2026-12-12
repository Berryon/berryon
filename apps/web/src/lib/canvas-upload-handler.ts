/**
 * Takes over image file drops/pastes on the tldraw canvas so the user sees the
 * image instantly while the R2 upload runs in the background.
 *
 * Placeholder mechanism: the tldraw asset is created with `src: null` and a
 * blob: URL is registered via editor.createTemporaryAssetPreview(assetId,
 * file). tldraw's useImageOrVideoAsset hook renders the preview when
 * asset.props.src is empty. This bypasses the asset schema's URL validator
 * (which only allows http/https/data/asset — blob: would throw).
 *
 * When the upload completes, asset.props.src is set to the CDN URL and the
 * shape's `source: "uploading"` marker flips to "uploaded", re-enabling the
 * selection toolbars.
 */

import { toast } from "sonner";
import type { Editor, TLAssetId, TLShapeId, VecLike } from "tldraw";
import { AssetRecordType, createShapeId } from "tldraw";
import { i18n } from "@/i18n";
import { requestCanvasSave } from "@/lib/canvas-events";
import { type Dimensions, fitPlacedSize } from "@/lib/canvas-placement-size";
import { ALLOWED_VIDEO_MIME, handleCanvasVideoUpload } from "@/lib/canvas-video-upload";
import { DEFAULT_MAX_IMAGE_SIZE, type ImageMeta, sanitizeMeta } from "@/lib/image-assets";
import { normalizeImageFile } from "@/lib/image-upload-file";
import { SVG_SHAPE_TYPE } from "@/lib/shapes/svg/svg-shape-util";
import { sanitizeSvgDocument } from "@/lib/svg/svg-sanitize";
import type { UploadTask } from "@/stores/upload-slice";
import { MAX_CONCURRENT_UPLOADS } from "@/stores/upload-slice";
import { useAIStore } from "@/stores/use-ai-store";

const ALLOWED_IMAGE_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

interface CreatedImageUploadShape {
  file: File;
  assetId: TLAssetId;
  shapeId: TLShapeId;
  objectUrl: string;
  dimensions: Dimensions;
}

function readDimensions(file: File): Promise<Dimensions> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image(); // cdn-image-ok: src is always a local blob: objectURL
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

async function createImageUploadShape(
  editor: Editor,
  file: File,
  point: VecLike,
): Promise<CreatedImageUploadShape> {
  const normalizedFile = await normalizeImageFile(file);
  if (!normalizedFile) {
    throw new Error(i18n.t("canvas:errors.uploadUnsupportedType"));
  }
  file = normalizedFile;
  if (!ALLOWED_IMAGE_MIME.has(file.type)) {
    throw new Error(i18n.t("canvas:errors.uploadUnsupportedType"));
  }

  const store = useAIStore.getState();
  if (!store.projectId) {
    throw new Error(i18n.t("canvas:errors.projectIdMissing"));
  }

  const dimensions = await readDimensions(file);
  const placed = fitPlacedSize(dimensions, DEFAULT_MAX_IMAGE_SIZE);

  const assetId: TLAssetId = AssetRecordType.createId();
  // Register a temporary blob: preview against this asset id. tldraw returns
  // the objectURL and auto-revokes it after 3 minutes. We keep our own handle
  // so the subscribe cleanup path can release it early on cancel/completion.
  const objectUrl = editor.createTemporaryAssetPreview(assetId, file) ?? "";
  editor.createAssets([
    {
      id: assetId,
      type: "image",
      typeName: "asset",
      props: {
        name: file.name,
        // src MUST stay null during placeholder phase — tldraw's asset schema
        // rejects blob: URLs. useImageOrVideoAsset falls back to
        // getTemporaryAssetPreview(assetId) when src is null.
        src: null,
        w: dimensions.width,
        h: dimensions.height,
        mimeType: file.type,
        isAnimated: false,
      },
      meta: {},
    },
  ]);

  const shapeId: TLShapeId = createShapeId();
  editor.createShape({
    id: shapeId,
    type: "image",
    x: point.x - placed.width / 2,
    y: point.y - placed.height / 2,
    props: {
      assetId,
      w: placed.width,
      h: placed.height,
    },
    meta: sanitizeMeta({
      source: "uploading",
      mediaType: "image",
      localPreviewUrl: objectUrl,
      originalFileName: file.name,
      originalWidth: dimensions.width,
      originalHeight: dimensions.height,
    } satisfies Partial<ImageMeta>),
  });

  return { assetId, shapeId, objectUrl, dimensions, file };
}

function getUploadingTaskId(shapeId: TLShapeId): string | undefined {
  const tasks = useAIStore.getState().uploadTasks;
  for (const t of tasks.values()) {
    if (t.shapeId === shapeId && t.status === "uploading") {
      return t.id;
    }
  }
  return undefined;
}

function writeUploadTaskMeta(
  editor: Editor,
  shapeId: TLShapeId,
  taskId: string,
  file: File,
  objectUrl: string,
  dimensions: Dimensions,
): void {
  editor.updateShape({
    id: shapeId,
    type: "image",
    meta: sanitizeMeta({
      source: "uploading",
      mediaType: "image",
      uploadTaskId: taskId,
      localPreviewUrl: objectUrl,
      originalFileName: file.name,
      originalWidth: dimensions.width,
      originalHeight: dimensions.height,
    } satisfies Partial<ImageMeta>),
  });
}

/**
 * Handles a single image file dropped onto the canvas. Returns after the shape
 * is created — the R2 upload continues in the background.
 */
export async function handleCanvasImageUpload(
  editor: Editor,
  file: File,
  point: VecLike,
): Promise<void> {
  const store = useAIStore.getState();
  const {
    assetId,
    shapeId,
    objectUrl,
    dimensions,
    file: normalizedFile,
  } = await createImageUploadShape(editor, file, point);

  // Kick off the upload. We don't await — the subscription below handles the
  // result so the drop flow can finish synchronously and the user sees the
  // shape immediately.
  store.uploadImage(normalizedFile, shapeId).catch(() => {
    // Errors are surfaced via the failed task state + UploadingOverlay's
    // retry/cancel UI. Nothing to do here.
  });

  // The taskId is assigned synchronously inside uploadImage → startUpload; we
  // need to read it back from the store. Find by shapeId.
  const taskId = getUploadingTaskId(shapeId);
  if (!taskId) {
    // Upload was rejected before a task record was created (e.g. concurrent cap
    // reached). Clean up the shape so we don't leave a dangling placeholder.
    // tldraw revokes the temporary preview URL on its own 3-min timer.
    editor.deleteShape(shapeId);
    editor.deleteAssets([assetId]);
    throw new Error(
      i18n.t("canvas:errors.maxConcurrentUploads", { count: MAX_CONCURRENT_UPLOADS }),
    );
  }

  // Write the taskId back onto the shape meta so UploadingOverlay can find it.
  writeUploadTaskMeta(editor, shapeId, taskId, file, objectUrl, dimensions);

  subscribeToTaskCompletion(editor, assetId, shapeId, taskId);
}

/**
 * Places a home-supplied reference image on the blank canvas, waits for the R2
 * upload, then returns the uploaded URL so generation can use it immediately.
 */
export async function placeAndUploadCanvasImage(
  editor: Editor,
  file: File,
  point: VecLike,
): Promise<{ shapeId: TLShapeId; r2Url: string; imageId: string }> {
  const store = useAIStore.getState();
  const {
    assetId,
    shapeId,
    objectUrl,
    dimensions,
    file: normalizedFile,
  } = await createImageUploadShape(editor, file, point);
  const uploadPromise = store.uploadImage(normalizedFile, shapeId);
  const taskId = getUploadingTaskId(shapeId);

  if (!taskId) {
    editor.deleteShape(shapeId);
    editor.deleteAssets([assetId]);
    const confirmed = await uploadPromise;
    return { shapeId, r2Url: confirmed.r2Url, imageId: confirmed.id };
  }

  writeUploadTaskMeta(editor, shapeId, taskId, file, objectUrl, dimensions);
  const confirmed = await uploadPromise;
  swapAssetSrc(editor, assetId, shapeId, {
    id: taskId,
    shapeId,
    file,
    fileName: file.name,
    fileSize: file.size,
    progress: 100,
    status: "completed",
    startedAt: Date.now(),
    mediaType: "image",
    r2Url: confirmed.r2Url,
    imageId: confirmed.id,
  });

  return { shapeId, r2Url: confirmed.r2Url, imageId: confirmed.id };
}

/**
 * Subscribes to the store until the task either completes (swap src) or is
 * removed from the tasks map (user cancelled). Unsubscribes itself in both
 * cases. On "failed" status, does nothing — UploadingOverlay owns retry/cancel.
 */
function subscribeToTaskCompletion(
  editor: Editor,
  assetId: TLAssetId,
  shapeId: TLShapeId,
  taskId: string,
): void {
  const unsubscribe = useAIStore.subscribe((state, prevState) => {
    const task = state.uploadTasks.get(taskId);
    const prevTask = prevState.uploadTasks.get(taskId);
    if (prevTask && !task) {
      // Task was cancelled/deleted. Shape removal (if user cancelled) is
      // handled elsewhere; here we just stop listening. tldraw revokes the
      // temporary preview URL on its own 3-min timer.
      unsubscribe();
      return;
    }
    if (!task) return;
    if (task.status === "completed" && task.r2Url && task.imageId) {
      swapAssetSrc(editor, assetId, shapeId, task);
      unsubscribe();
    }
  });
}

function swapAssetSrc(
  editor: Editor,
  assetId: TLAssetId,
  shapeId: TLShapeId,
  task: UploadTask,
): void {
  const asset = editor.getAsset(assetId);
  if (!asset || asset.type !== "image") {
    // Shape may have been deleted; bail.
    return;
  }
  editor.updateAssets([
    {
      id: assetId,
      type: "image",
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
      type: "image",
      meta: sanitizeMeta({
        source: "uploaded",
        mediaType: "image",
        imageId: task.imageId,
        // Name uploads after their file so the media label and Layers show a readable title.
        name: prevMeta?.name || prevMeta?.originalFileName?.replace(/\.[^./]+$/, "") || undefined,
        originalFileName: prevMeta?.originalFileName,
        originalWidth: prevMeta?.originalWidth,
        originalHeight: prevMeta?.originalHeight,
      } satisfies Partial<ImageMeta>),
    });
  }

  requestCanvasSave();
}

/**
 * Entry point wired to `editor.registerExternalContentHandler('files', …)`.
 * Routes image and video files through our upload flow; delegates anything
 * else (pdf, zip, etc.) to tldraw's default external-content handler.
 */
export async function handleExternalFiles(
  editor: Editor,
  files: File[],
  point: VecLike | undefined,
  nonMediaFallback: (nonMediaFiles: File[]) => Promise<void>,
): Promise<void> {
  const images: File[] = [];
  const videos: File[] = [];
  const svgs: File[] = [];
  const others: File[] = [];
  for (const f of files) {
    if (f.type === "image/svg+xml" || f.name.toLowerCase().endsWith(".svg")) {
      svgs.push(f);
      continue;
    }
    const image = await normalizeImageFile(f);
    if (image) images.push(image);
    else if (ALLOWED_IMAGE_MIME.has(f.type)) images.push(f);
    else if (ALLOWED_VIDEO_MIME.has(f.type)) videos.push(f);
    else others.push(f);
  }

  const basePoint = point ?? editor.getViewportPageBounds().center;
  const stride = 32; // stagger multiple items so they don't stack exactly

  for (let i = 0; i < svgs.length; i++) {
    const file = svgs[i];
    const offset = { x: basePoint.x + i * stride, y: basePoint.y + i * stride };
    try {
      const sanitized = sanitizeSvgDocument(await file.text());
      if (!sanitized) throw new Error(i18n.t("canvas:errors.uploadUnsupportedType"));
      const placed = fitPlacedSize({ width: sanitized.width, height: sanitized.height }, 420);
      const shapeId = createShapeId();
      const baseName = file.name.replace(/\.svg$/i, "").trim() || "Vector SVG";
      editor.createShape({
        id: shapeId,
        type: SVG_SHAPE_TYPE,
        x: offset.x - placed.width / 2,
        y: offset.y - placed.height / 2,
        props: {
          w: placed.width,
          h: placed.height,
          svgText: sanitized.svgText,
          name: baseName,
        },
        meta: sanitizeMeta({
          source: "uploaded",
          naturalWidth: sanitized.width,
          naturalHeight: sanitized.height,
        }),
      });
      editor.select(shapeId);
      requestCanvasSave();
    } catch (err) {
      const msg = err instanceof Error ? err.message : i18n.t("canvas:errors.uploadFailed");
      toast.error(msg);
    }
  }

  for (let i = 0; i < images.length; i++) {
    const offset = {
      x: basePoint.x + (svgs.length + i) * stride,
      y: basePoint.y + (svgs.length + i) * stride,
    };
    try {
      await handleCanvasImageUpload(editor, images[i], offset);
    } catch (err) {
      const msg = err instanceof Error ? err.message : i18n.t("canvas:errors.uploadFailed");
      toast.error(msg);
    }
  }

  for (let i = 0; i < videos.length; i++) {
    const offset = {
      x: basePoint.x + (svgs.length + images.length + i) * stride,
      y: basePoint.y + (svgs.length + images.length + i) * stride,
    };
    try {
      await handleCanvasVideoUpload(editor, videos[i], offset);
    } catch (err) {
      const msg = err instanceof Error ? err.message : i18n.t("canvas:errors.uploadFailed");
      toast.error(msg);
    }
  }

  if (others.length > 0) {
    await nonMediaFallback(others);
  }
}
