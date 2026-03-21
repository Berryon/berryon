import type { ImageMeta } from "@/lib/image-assets";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { STORYBOARD_TABLE_TYPE } from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { useAIStore } from "@/stores/use-ai-store";
import { toast } from "sonner";
import {
  DefaultContextMenu,
  PasteMenuItem,
  SelectAllMenuItem,
  type TLImageShape,
  type TLShape,
  type TLUiContextMenuProps,
  type TLVideoShape,
  TldrawUiMenuActionItem,
  TldrawUiMenuGroup,
  TldrawUiMenuItem,
  TldrawUiMenuSubmenu,
  useEditor,
  useValue,
} from "tldraw";

type ContextTargetKind = "canvas" | "image" | "video" | "script" | "storyboard" | "shape";

interface ContextTarget {
  kind: ContextTargetKind;
  shape: TLShape | null;
}

function getContextTarget(editor: ReturnType<typeof useEditor>): ContextTarget {
  const shapeAtPoint = editor.getShapeAtPoint(editor.inputs.currentPagePoint, {
    hitInside: true,
    margin: 0,
  });

  if (!shapeAtPoint) {
    return { kind: "canvas", shape: null };
  }

  if (shapeAtPoint.type === "video") {
    return { kind: "video", shape: shapeAtPoint };
  }

  if (shapeAtPoint.type === "image") {
    return { kind: "image", shape: shapeAtPoint };
  }

  if (shapeAtPoint.type === SCRIPT_SHAPE_TYPE) {
    return { kind: "script", shape: shapeAtPoint };
  }

  if (shapeAtPoint.type === STORYBOARD_TABLE_TYPE) {
    return { kind: "storyboard", shape: shapeAtPoint };
  }

  return { kind: "shape", shape: shapeAtPoint };
}

function getMediaExportSource(
  editor: ReturnType<typeof useEditor>,
  shape: TLShape | null,
): { url: string; filename: string; mediaType: "image" | "video" } | null {
  if (!shape) return null;

  if (shape.type === "video") {
    const videoShape = shape as TLVideoShape;
    const meta = videoShape.meta as ImageMeta | undefined;
    const asset = videoShape.props.assetId ? editor.getAsset(videoShape.props.assetId) : null;
    const url = meta?.videoUrl || asset?.props.src;
    if (!url) return null;
    return {
      url,
      filename: meta?.originalFileName || `video-${Date.now()}.mp4`,
      mediaType: "video",
    };
  }

  if (shape.type === "image") {
    const imageShape = shape as TLImageShape;
    const meta = imageShape.meta as ImageMeta | undefined;
    const asset = imageShape.props.assetId ? editor.getAsset(imageShape.props.assetId) : null;
    const url = meta?.localPreviewUrl || asset?.props.src;
    if (!url) return null;
    return {
      url,
      filename: meta?.originalFileName || `image-${Date.now()}.png`,
      mediaType: "image",
    };
  }

  return null;
}

function triggerDownload(blob: Blob, filename: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}

async function downloadOriginal(url: string, filename: string) {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    triggerDownload(blob, filename);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

async function exportImageVariant(
  url: string,
  filename: string,
  mimeType: "image/png" | "image/jpeg" | "image/webp",
) {
  const response = await fetch(url);
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("image-load-failed"));
      img.src = objectUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas-context-failed");
    context.drawImage(image, 0, 0);

    const exportedBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (nextBlob) => {
          if (!nextBlob) {
            reject(new Error("canvas-export-failed"));
            return;
          }
          resolve(nextBlob);
        },
        mimeType,
        mimeType === "image/jpeg" || mimeType === "image/webp" ? 0.92 : undefined,
      );
    });

    const extension = mimeType === "image/png" ? "png" : mimeType === "image/jpeg" ? "jpg" : "webp";
    const baseName = filename.replace(/\.[^.]+$/, "");
    triggerDownload(exportedBlob, `${baseName}.${extension}`);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function openUploadPicker(editor: ReturnType<typeof useEditor>) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*,video/*";
  input.multiple = true;
  input.onchange = () => {
    if (!input.files || input.files.length === 0) return;
    editor.putExternalContent({
      type: "files",
      files: Array.from(input.files),
      point: editor.inputs.currentPagePoint,
    });
  };
  input.click();
}

function focusGenerator(mode: "image" | "video") {
  useAIStore.getState().setMediaMode(mode);
  window.dispatchEvent(new CustomEvent("berryon:focus-generator", { detail: { mode } }));
}

function ExportMenuItem({ shape }: { shape: TLShape | null }) {
  const editor = useEditor();
  const exportSource = getMediaExportSource(editor, shape);

  if (!exportSource) return null;

  return (
    <TldrawUiMenuSubmenu id="berryon-export" label="导出" size="small">
      <TldrawUiMenuGroup id="berryon-export-group">
        <TldrawUiMenuItem
          id="berryon-export-original"
          label={exportSource.mediaType === "video" ? "下载原视频" : "下载原图"}
          onSelect={async () => {
            await downloadOriginal(exportSource.url, exportSource.filename);
          }}
        />
        {exportSource.mediaType === "image" && (
          <>
            <TldrawUiMenuItem
              id="berryon-export-png"
              label="导出 PNG"
              onSelect={async () => {
                try {
                  await exportImageVariant(exportSource.url, exportSource.filename, "image/png");
                } catch {
                  toast.error("导出 PNG 失败");
                }
              }}
            />
            <TldrawUiMenuItem
              id="berryon-export-jpg"
              label="导出 JPG"
              onSelect={async () => {
                try {
                  await exportImageVariant(exportSource.url, exportSource.filename, "image/jpeg");
                } catch {
                  toast.error("导出 JPG 失败");
                }
              }}
            />
            <TldrawUiMenuItem
              id="berryon-export-webp"
              label="导出 WebP"
              onSelect={async () => {
                try {
                  await exportImageVariant(exportSource.url, exportSource.filename, "image/webp");
                } catch {
                  toast.error("导出 WebP 失败");
                }
              }}
            />
          </>
        )}
      </TldrawUiMenuGroup>
    </TldrawUiMenuSubmenu>
  );
}

function LayerMenu() {
  const editor = useEditor();
  const selectedShapeIds = useValue(
    "berryon-context-menu-selected-shapes",
    () => editor.getSelectedShapeIds(),
    [editor],
  );

  const hasSelection = selectedShapeIds.length > 0;

  return (
    <TldrawUiMenuSubmenu id="berryon-layer" label="层级" size="small">
      <TldrawUiMenuGroup id="berryon-layer-group">
        <TldrawUiMenuItem
          id="berryon-layer-front"
          label="置于最前"
          disabled={!hasSelection}
          onSelect={() => {
            editor.bringToFront(selectedShapeIds);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-layer-forward"
          label="上移一层"
          disabled={!hasSelection}
          onSelect={() => {
            editor.bringForward(selectedShapeIds);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-layer-backward"
          label="下移一层"
          disabled={!hasSelection}
          onSelect={() => {
            editor.sendBackward(selectedShapeIds);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-layer-back"
          label="置于最后"
          disabled={!hasSelection}
          onSelect={() => {
            editor.sendToBack(selectedShapeIds);
          }}
        />
      </TldrawUiMenuGroup>
    </TldrawUiMenuSubmenu>
  );
}

function BerryonContextMenuContent() {
  const editor = useEditor();
  const selectToolActive = useValue(
    "berryon-context-menu-select-tool",
    () => editor.getCurrentToolId() === "select",
    [editor],
  );
  const target = useValue("berryon-context-target", () => getContextTarget(editor), [editor]);

  if (!selectToolActive) return null;

  if (target.kind === "canvas") {
    return (
      <>
        <TldrawUiMenuGroup id="berryon-generate">
          <TldrawUiMenuItem
            id="berryon-generate-image"
            label="生成图片"
            onSelect={() => focusGenerator("image")}
          />
          <TldrawUiMenuItem
            id="berryon-generate-video"
            label="生成视频"
            onSelect={() => focusGenerator("video")}
          />
          <TldrawUiMenuItem
            id="berryon-upload-media"
            label="上传素材"
            onSelect={() => openUploadPicker(editor)}
          />
        </TldrawUiMenuGroup>
        <TldrawUiMenuGroup id="berryon-canvas-clipboard">
          <PasteMenuItem />
        </TldrawUiMenuGroup>
        <TldrawUiMenuGroup id="berryon-canvas-select">
          <SelectAllMenuItem />
        </TldrawUiMenuGroup>
      </>
    );
  }

  if (target.kind === "image" || target.kind === "video") {
    return (
      <>
        <TldrawUiMenuGroup id="berryon-shape-export">
          <ExportMenuItem shape={target.shape} />
          <TldrawUiMenuActionItem actionId="copy" />
          <LayerMenu />
        </TldrawUiMenuGroup>
        <TldrawUiMenuGroup id="berryon-shape-delete">
          <TldrawUiMenuActionItem actionId="delete" />
        </TldrawUiMenuGroup>
      </>
    );
  }

  return (
    <>
      <TldrawUiMenuGroup id="berryon-generic-shape">
        <TldrawUiMenuActionItem actionId="copy" />
        <LayerMenu />
      </TldrawUiMenuGroup>
      <TldrawUiMenuGroup id="berryon-generic-delete">
        <TldrawUiMenuActionItem actionId="delete" />
      </TldrawUiMenuGroup>
    </>
  );
}

export function CanvasContextMenu(props: TLUiContextMenuProps) {
  return (
    <DefaultContextMenu {...props}>
      <BerryonContextMenuContent />
    </DefaultContextMenu>
  );
}
