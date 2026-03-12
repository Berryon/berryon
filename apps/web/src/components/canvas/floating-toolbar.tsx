import { requestCanvasSave } from "@/lib/canvas-events";
import {
  DEFAULT_MAX_IMAGE_SIZE,
  type ImageMeta,
  getImageDimensions,
  removePlaceholderShape,
} from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { Copy, CornersOut, Download, Info, PaintBrush, SpinnerGap } from "@phosphor-icons/react";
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

export function FloatingToolbar() {
  const editor = useEditor();
  const { editMode, enterInpaintMode, upscaleImage, isUpscaling } = useAIStore();
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [toolbarPosition, setToolbarPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track dragging state using tldraw's pointer state
  useEffect(() => {
    const checkDragging = () => {
      const isDraggingNow = editor.inputs.isDragging;
      setIsDragging(isDraggingNow);
    };
    const interval = setInterval(checkDragging, 50);
    return () => clearInterval(interval);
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
    const dispose = editor.store.listen(() => updateSelection());
    return () => dispose();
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

    const shape = getSelectedShape();
    if (!shape) return;

    // Create placeholder immediately to the right of the original shape
    const placeholderAssetId = AssetRecordType.createId();
    editor.createAssets([
      {
        id: placeholderAssetId,
        type: "image",
        typeName: "asset",
        props: {
          name: "placeholder",
          src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          w: 1,
          h: 1,
          mimeType: "image/png",
          isAnimated: false,
        },
        meta: {},
      },
    ]);
    const placeholderId = createShapeId();
    editor.createShape({
      id: placeholderId,
      type: "image",
      x: shape.x + shape.props.w + 20,
      y: shape.y,
      props: { assetId: placeholderAssetId, w: shape.props.w, h: shape.props.h },
      meta: { source: "generating", modelName: `Imagen Upscale (${factor})` } as ImageMeta,
    });
    editor.select(placeholderId);

    try {
      const { imageUrl } = await upscaleImage(imageData, factor);

      const dimensions = await getImageDimensions(imageUrl);
      let displayW = dimensions.width;
      let displayH = dimensions.height;
      const maxEdge = Math.max(displayW, displayH);
      if (maxEdge > DEFAULT_MAX_IMAGE_SIZE) {
        const scale = DEFAULT_MAX_IMAGE_SIZE / maxEdge;
        displayW = Math.round(displayW * scale);
        displayH = Math.round(displayH * scale);
      }

      // Replace placeholder with real upscaled image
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

      editor.updateShape({
        id: placeholderId,
        type: "image",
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
      editor.select(placeholderId);
      requestCanvasSave();
    } catch (error) {
      removePlaceholderShape(editor, placeholderId);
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
  // pointer-events-auto needed because tldraw's InFrontOfTheCanvas has pointer-events: none
  return (
    <div
      className="pointer-events-auto fixed z-50 flex items-center gap-1 whitespace-nowrap rounded-full border border-white/10 bg-surface px-2 py-1.5 shadow-lg"
      style={{
        left: toolbarPosition.x,
        top: toolbarPosition.y,
        transform: "translateX(-50%)",
      }}
    >
      {/* Copy */}
      <button
        type="button"
        onClick={handleCopy}
        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        title="复制图片"
      >
        <Copy className="h-4 w-4" />
        <span>复制</span>
      </button>

      {/* Download */}
      <button
        type="button"
        onClick={handleDownload}
        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        title="下载图片"
      >
        <Download className="h-4 w-4" />
        <span>下载</span>
      </button>

      {/* Divider */}
      <div className="mx-1 h-6 w-px bg-accent" />

      {/* Inpaint + Upscale - hidden for video shapes */}
      {!isVideo && (
        <>
          <button
            type="button"
            onClick={handleInpaint}
            disabled={isUploading}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
              isUploading
                ? "cursor-not-allowed text-muted-foreground"
                : "text-foreground hover:bg-muted"
            }`}
            title={isUploading ? "请等待图片上传完成" : "局部重绘"}
          >
            <PaintBrush className="h-4 w-4" />
            <span>局部重绘</span>
          </button>

          {/* Upscale */}
          <ToolbarDropdownButton
            icon={<CornersOut className="h-4 w-4" />}
            label="放大"
            options={getUpscaleOptions()}
            onSelect={handleUpscale}
            disabled={isUploading}
            loading={isUpscaling}
            loadingIcon={<SpinnerGap className="h-4 w-4 animate-spin" />}
            loadingLabel="放大中..."
            title={
              isUpscaling ? "正在放大..." : isUploading ? "请等待图片上传完成" : "选择放大倍数"
            }
          />

          {/* Divider */}
          <div className="mx-1 h-6 w-px bg-accent" />
        </>
      )}

      {/* Info - hover to show */}
      <InfoPopover
        meta={meta}
        isVideo={isVideo}
        showInfo={showInfo}
        hoverTimerRef={hoverTimerRef}
        onShow={() => setShowInfo(true)}
        onHide={() => setShowInfo(false)}
      />
    </div>
  );
}

// --- Info Popover ---
function formatRelativeTime(ts: number): string {
  const d = Date.now() - ts;
  const m = Math.floor(d / 60000);
  if (m < 1) return "刚刚";
  if (m < 60) return `${m} 分钟前`;
  const h = Math.floor(d / 3600000);
  if (h < 24) return `${h} 小时前`;
  return `${Math.floor(d / 86400000)} 天前`;
}

const InfoRow = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex items-start justify-between">
    <span className="text-xs text-muted-foreground">{label}</span>
    <span className="text-xs font-medium text-foreground">{children}</span>
  </div>
);

function InfoPopover({
  meta,
  isVideo,
  showInfo,
  hoverTimerRef,
  onShow,
  onHide,
}: {
  meta: ImageMeta | null | undefined;
  isVideo: boolean;
  showInfo: boolean;
  hoverTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  onShow: () => void;
  onHide: () => void;
}) {
  return (
    <div
      className="relative"
      onMouseEnter={() => {
        if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
        onShow();
      }}
      onMouseLeave={() => {
        hoverTimerRef.current = setTimeout(onHide, 150);
      }}
    >
      <button
        type="button"
        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
          showInfo ? "bg-muted text-foreground" : "text-foreground hover:bg-muted"
        }`}
      >
        <Info className="h-4 w-4" />
        <span>信息</span>
      </button>

      {showInfo && (
        <div className="absolute left-full top-1/2 ml-2 w-64 -translate-y-1/2 overflow-hidden rounded-xl border border-white/10 bg-surface shadow-xl animate-in fade-in-0 zoom-in-95">
          <div className="border-b border-border px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {isVideo ? "视频信息" : "图片信息"}
            </p>
          </div>
          <div className="space-y-2.5 px-4 py-3">
            <InfoRow label="类型">{isVideo ? "视频" : "图片"}</InfoRow>
            <InfoRow label="来源">
              {meta?.source === "ai-generated" ? "AI 生成" : "本地上传"}
            </InfoRow>
            {meta?.source === "ai-generated" && meta.modelName && (
              <InfoRow label="模型">{meta.modelName}</InfoRow>
            )}
            {meta?.originalWidth && meta?.originalHeight && (
              <InfoRow label="分辨率">
                {meta.originalWidth} × {meta.originalHeight}
              </InfoRow>
            )}
            {meta?.source === "ai-generated" && meta.aspectRatio && (
              <InfoRow label="比例">{meta.aspectRatio}</InfoRow>
            )}
            {meta?.source === "ai-generated" && meta.generatedAt && (
              <InfoRow label="生成时间">{formatRelativeTime(meta.generatedAt)}</InfoRow>
            )}
            {meta?.source === "ai-generated" && meta.prompt && (
              <div className="border-t border-border pt-2">
                <span className="mb-1 block text-xs text-muted-foreground">Prompt</span>
                <p className="line-clamp-4 text-xs leading-relaxed text-foreground">
                  {meta.prompt}
                </p>
              </div>
            )}
            {!meta && <p className="text-xs text-muted-foreground">暂无信息</p>}
          </div>
        </div>
      )}
    </div>
  );
}
