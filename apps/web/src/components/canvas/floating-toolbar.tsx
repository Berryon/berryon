import { requestCanvasSave } from "@/lib/canvas-events";
import { DEFAULT_MAX_IMAGE_SIZE, type ImageMeta, getImageDimensions } from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { Copy, Download, Info, Loader2, Maximize, Paintbrush } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AssetRecordType,
  type TLImageShape,
  type TLShapeId,
  type TLVideoShape,
  createShapeId,
  useEditor,
} from "tldraw";
import { type DropdownOption, ToolbarDropdownButton } from "./toolbar-dropdown-button";

// Shape types that show the floating toolbar
type ToolbarShape = TLImageShape | TLVideoShape;

// Format timestamp to relative time
function formatRelativeTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes} 分钟前`;
  if (hours < 24) return `${hours} 小时前`;
  return `${days} 天前`;
}

export function FloatingToolbar() {
  const editor = useEditor();
  const { editMode, enterInpaintMode, upscaleImage, isUpscaling } = useAIStore();
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [toolbarPosition, setToolbarPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const infoRef = useRef<HTMLDivElement>(null);

  // Close info popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (infoRef.current && !infoRef.current.contains(event.target as Node)) {
        setShowInfo(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Track dragging state using tldraw's pointer state
  useEffect(() => {
    const checkDragging = () => {
      const isDraggingNow = editor.inputs.isDragging;
      setIsDragging(isDraggingNow);
    };
    const interval = setInterval(checkDragging, 50);
    return () => {
      clearInterval(interval);
    };
  }, [editor]);

  // Update selection and position
  const updateSelection = useCallback(() => {
    const selectedShapes = editor.getSelectedShapes();

    // Check if exactly one image or video is selected
    const shape = selectedShapes[0];
    if (selectedShapes.length === 1 && (shape.type === "image" || shape.type === "video")) {
      setSelectedImageId(shape.id);

      const bounds = editor.getShapePageBounds(shape.id);
      if (bounds) {
        const screenPoint = editor.pageToScreen({ x: bounds.x + bounds.w / 2, y: bounds.y });
        setToolbarPosition({
          x: screenPoint.x,
          y: screenPoint.y - 60,
        });
      }
    } else {
      setSelectedImageId(null);
      setToolbarPosition(null);
      setShowInfo(false);
    }
  }, [editor]);

  // Listen for selection and camera changes
  useEffect(() => {
    updateSelection();
    const disposables = [editor.store.listen(() => updateSelection())];
    return () => {
      disposables.forEach((d) => d());
    };
  }, [editor, updateSelection]);

  // Get the selected shape (image or video)
  const getSelectedShape = (): ToolbarShape | null => {
    if (!selectedImageId) return null;
    const shape = editor.getShape(selectedImageId as TLShapeId);
    if (!shape || (shape.type !== "image" && shape.type !== "video")) return null;
    return shape as ToolbarShape;
  };

  // Get the asset src URL from selected shape
  const getSelectedAssetUrl = (): string | null => {
    const shape = getSelectedShape();
    if (!shape) return null;
    const assetId = shape.props.assetId;
    if (!assetId) return null;
    const asset = editor.getAsset(assetId);
    if (!asset) return null;
    return asset.props.src || null;
  };

  // Get meta info from selected shape (image or video)
  const getSelectedImageMeta = (): ImageMeta | null => {
    const shape = getSelectedShape();
    if (!shape) return null;
    return (shape.meta as unknown as ImageMeta) || null;
  };

  // Duplicate shape and place it to the right of the original
  const handleCopy = () => {
    const shape = getSelectedShape();
    if (!shape) return;

    const newShapeId = createShapeId();
    editor.createShape({
      id: newShapeId,
      type: shape.type,
      x: shape.x + shape.props.w + 20,
      y: shape.y,
      props: {
        assetId: shape.props.assetId,
        w: shape.props.w,
        h: shape.props.h,
      },
      meta: shape.meta,
    });
    editor.select(newShapeId);
  };

  // Download image or video
  const handleDownload = () => {
    const shape = getSelectedShape();
    const meta = getSelectedImageMeta();
    const isVid = shape?.type === "video";

    let downloadUrl: string | null = null;
    if (meta?.source === "uploading" && meta.localPreviewUrl) {
      downloadUrl = meta.localPreviewUrl;
    } else if (isVid && meta?.videoUrl) {
      downloadUrl = meta.videoUrl;
    } else {
      downloadUrl = getSelectedAssetUrl();
    }
    if (!downloadUrl) return;

    if (downloadUrl.startsWith("data:")) {
      const link = document.createElement("a");
      link.href = downloadUrl;
      const defaultName = isVid ? `video-${Date.now()}.mp4` : `image-${Date.now()}.png`;
      link.download = meta?.originalFileName || defaultName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }
    window.open(downloadUrl, "_blank");
  };

  // Handle inpaint button click
  const handleInpaint = () => {
    const imageData = getSelectedAssetUrl();
    if (!imageData || !selectedImageId) return;

    const meta = getSelectedImageMeta();
    if (meta?.source === "generating") {
      alert("请等待图片生成完成");
      return;
    }
    if (meta?.source === "uploading") {
      alert("请等待图片上传完成");
      return;
    }
    enterInpaintMode(selectedImageId, imageData);
  };

  // Build upscale dropdown options with estimated output resolution and 17MP validation
  const getUpscaleOptions = (): DropdownOption<"x2" | "x4">[] => {
    const MAX_OUTPUT_MEGAPIXELS = 17;
    // Get real pixel dimensions: prefer meta, fallback to shape props
    const sourceMeta = getSelectedImageMeta();
    const sourceShape = getSelectedShape();
    let dims: { width: number; height: number } | null = null;
    if (sourceMeta?.originalWidth && sourceMeta?.originalHeight) {
      dims = { width: sourceMeta.originalWidth, height: sourceMeta.originalHeight };
    } else if (sourceShape && sourceShape.type === "image") {
      dims = { width: sourceShape.props.w, height: sourceShape.props.h };
    }
    const factors: Array<{ value: "x2" | "x4"; multiplier: number; label: string }> = [
      { value: "x2", multiplier: 2, label: "2x 放大" },
      { value: "x4", multiplier: 4, label: "4x 放大" },
    ];

    return factors.map(({ value, multiplier, label }) => {
      if (!dims) {
        return { value, label };
      }
      const outW = dims.width * multiplier;
      const outH = dims.height * multiplier;
      const outMP = (outW * outH) / 1_000_000;
      const exceedsLimit = outMP > MAX_OUTPUT_MEGAPIXELS;

      return {
        value,
        label,
        sublabel: "30 积分",
        description: `${dims.width}×${dims.height} → ${outW}×${outH}`,
        disabled: exceedsLimit,
        disabledReason: exceedsLimit
          ? `输出 ${outMP.toFixed(1)}MP，超过 ${MAX_OUTPUT_MEGAPIXELS}MP 限制`
          : undefined,
      };
    });
  };

  // Handle upscale with factor
  const handleUpscale = async (factor: "x2" | "x4") => {
    const imageData = getSelectedAssetUrl();
    if (!imageData || !selectedImageId) return;

    const meta = getSelectedImageMeta();
    if (meta?.source === "generating") {
      alert("请等待图片生成完成");
      return;
    }
    if (meta?.source === "uploading") {
      alert("请等待图片上传完成");
      return;
    }

    try {
      const { imageUrl } = await upscaleImage(imageData, factor);
      const shape = getSelectedShape();
      if (!shape) return;

      const dimensions = await getImageDimensions(imageUrl);
      let displayW = dimensions.width;
      let displayH = dimensions.height;
      const maxEdge = Math.max(displayW, displayH);
      if (maxEdge > DEFAULT_MAX_IMAGE_SIZE) {
        const scale = DEFAULT_MAX_IMAGE_SIZE / maxEdge;
        displayW = Math.round(displayW * scale);
        displayH = Math.round(displayH * scale);
      }

      const newAssetId = AssetRecordType.createId();
      editor.createAssets([
        {
          id: newAssetId,
          type: "image",
          typeName: "asset",
          props: {
            name: "upscaled-image.png",
            src: imageUrl,
            w: dimensions.width,
            h: dimensions.height,
            mimeType: "image/png",
            isAnimated: false,
          },
          meta: {},
        },
      ]);

      const newShapeId = createShapeId();
      editor.createShape({
        id: newShapeId,
        type: "image",
        x: shape.x + shape.props.w + 20,
        y: shape.y,
        props: { assetId: newAssetId, w: displayW, h: displayH },
        meta: {
          source: "ai-generated",
          modelId: "imagen-4.0-upscale-preview",
          modelName: `Imagen Upscale (${factor})`,
          generatedAt: Date.now(),
          originalWidth: dimensions.width,
          originalHeight: dimensions.height,
        } as ImageMeta,
      });
      editor.select(newShapeId);
      requestCanvasSave();
    } catch (error) {
      const message = error instanceof Error ? error.message : "放大失败";
      alert(message);
    }
  };

  // Check shape state
  const currentMeta = getSelectedImageMeta();
  const isUploading = currentMeta?.source === "uploading";
  const isVideo = getSelectedShape()?.type === "video";

  // Hide toolbar when no shape selected, no position, during drag, or in edit mode
  if (!selectedImageId || !toolbarPosition || isDragging || editMode !== "normal") {
    return null;
  }

  const meta = currentMeta;

  // Note: pointer-events-auto is needed because tldraw's InFrontOfTheCanvas has pointer-events: none
  return (
    <div
      className="pointer-events-auto fixed z-50 flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-1.5 shadow-lg"
      style={{
        left: toolbarPosition.x,
        top: toolbarPosition.y,
        transform: "translateX(-50%)",
      }}
    >
      {/* Copy */}
      <button
        onClick={handleCopy}
        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100"
        title="复制图片"
      >
        <Copy className="h-4 w-4" />
        <span>复制</span>
      </button>

      {/* Download */}
      <button
        onClick={handleDownload}
        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100"
        title="下载图片"
      >
        <Download className="h-4 w-4" />
        <span>下载</span>
      </button>

      {/* Divider */}
      <div className="mx-1 h-6 w-px bg-gray-200" />

      {/* Inpaint + Upscale - hidden for video shapes */}
      {!isVideo && (
        <>
          <button
            onClick={handleInpaint}
            disabled={isUploading}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
              isUploading ? "cursor-not-allowed text-gray-400" : "text-gray-700 hover:bg-gray-100"
            }`}
            title={isUploading ? "请等待图片上传完成" : "局部重绘"}
          >
            <Paintbrush className="h-4 w-4" />
            <span>局部重绘</span>
          </button>

          {/* Upscale */}
          <ToolbarDropdownButton
            icon={<Maximize className="h-4 w-4" />}
            label="放大"
            options={getUpscaleOptions()}
            onSelect={handleUpscale}
            disabled={isUploading}
            loading={isUpscaling}
            loadingIcon={<Loader2 className="h-4 w-4 animate-spin" />}
            loadingLabel="放大中..."
            title={
              isUpscaling ? "正在放大..." : isUploading ? "请等待图片上传完成" : "选择放大倍数"
            }
          />

          {/* Divider */}
          <div className="mx-1 h-6 w-px bg-gray-200" />
        </>
      )}

      {/* Info */}
      <div className="relative" ref={infoRef}>
        <button
          onClick={() => setShowInfo(!showInfo)}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
            showInfo ? "bg-gray-100 text-gray-900" : "text-gray-700 hover:bg-gray-100"
          }`}
          title="图片信息"
        >
          <Info className="h-4 w-4" />
          <span>信息</span>
        </button>

        {/* Info Popover */}
        {showInfo && (
          <div className="absolute bottom-full left-1/2 mb-2 w-64 -translate-x-1/2 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
            <div className="border-b border-gray-100 px-4 py-3">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                {isVideo ? "视频信息" : "图片信息"}
              </p>
            </div>
            <div className="space-y-2.5 px-4 py-3">
              {/* Media type */}
              <div className="flex items-start justify-between">
                <span className="text-xs text-gray-500">类型</span>
                <span className="text-xs font-medium text-gray-900">
                  {isVideo ? "视频" : "图片"}
                </span>
              </div>

              {/* Source */}
              <div className="flex items-start justify-between">
                <span className="text-xs text-gray-500">来源</span>
                <span className="text-xs font-medium text-gray-900">
                  {meta?.source === "ai-generated" ? "AI 生成" : "本地上传"}
                </span>
              </div>

              {/* Model (AI only) */}
              {meta?.source === "ai-generated" && meta.modelName && (
                <div className="flex items-start justify-between">
                  <span className="text-xs text-gray-500">模型</span>
                  <span className="text-xs font-medium text-gray-900">{meta.modelName}</span>
                </div>
              )}

              {/* Resolution */}
              {meta?.originalWidth && meta?.originalHeight && (
                <div className="flex items-start justify-between">
                  <span className="text-xs text-gray-500">分辨率</span>
                  <span className="text-xs font-medium text-gray-900">
                    {meta.originalWidth} × {meta.originalHeight}
                  </span>
                </div>
              )}

              {/* Aspect Ratio (AI only) */}
              {meta?.source === "ai-generated" && meta.aspectRatio && (
                <div className="flex items-start justify-between">
                  <span className="text-xs text-gray-500">比例</span>
                  <span className="text-xs font-medium text-gray-900">{meta.aspectRatio}</span>
                </div>
              )}

              {/* Generated At (AI only) */}
              {meta?.source === "ai-generated" && meta.generatedAt && (
                <div className="flex items-start justify-between">
                  <span className="text-xs text-gray-500">生成时间</span>
                  <span className="text-xs font-medium text-gray-900">
                    {formatRelativeTime(meta.generatedAt)}
                  </span>
                </div>
              )}

              {/* Prompt (AI only) */}
              {meta?.source === "ai-generated" && meta.prompt && (
                <div className="border-t border-gray-100 pt-2">
                  <span className="mb-1 block text-xs text-gray-500">Prompt</span>
                  <p className="line-clamp-4 text-xs leading-relaxed text-gray-700">
                    {meta.prompt}
                  </p>
                </div>
              )}

              {/* No meta available */}
              {!meta && <p className="text-xs text-gray-500">暂无信息</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
