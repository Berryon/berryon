import { i18n } from "@/i18n";
import type { ImageMeta } from "@/lib/image-assets";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { STICKY_NOTE_SHAPE_TYPE } from "@/lib/shapes/sticky-note/sticky-note-types";
import { STORYBOARD_TABLE_TYPE } from "@/lib/shapes/storyboard-table/storyboard-table-types";
import {
  ImageIcon,
  NoteIcon,
  TextTIcon,
  UploadSimpleIcon,
  VideoCameraIcon,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  DefaultContextMenu,
  GroupMenuItem,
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
  ToggleSnapModeItem,
  UngroupMenuItem,
  useEditor,
  useValue,
} from "tldraw";
import { createDraftMediaCard, openCanvasUploadPicker } from "./canvas-media-card";

type ContextTargetKind =
  | "canvas"
  | "image"
  | "video"
  | "script"
  | "storyboard"
  | "sticky-note"
  | "shape";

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

  if (shapeAtPoint.type === STICKY_NOTE_SHAPE_TYPE) {
    return { kind: "sticky-note", shape: shapeAtPoint };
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

function ExportMenuItem({ shape }: { shape: TLShape | null }) {
  const editor = useEditor();
  const exportSource = getMediaExportSource(editor, shape);

  if (!exportSource) return null;

  return (
    <TldrawUiMenuSubmenu
      id="berryon-export"
      label={i18n.t("canvas:contextMenu.export")}
      size="small"
    >
      <TldrawUiMenuGroup id="berryon-export-group">
        <TldrawUiMenuItem
          id="berryon-export-original"
          label={
            exportSource.mediaType === "video"
              ? i18n.t("canvas:contextMenu.downloadOriginalVideo")
              : i18n.t("canvas:contextMenu.downloadOriginalImage")
          }
          onSelect={async () => {
            await downloadOriginal(exportSource.url, exportSource.filename);
          }}
        />
        {exportSource.mediaType === "image" && (
          <>
            <TldrawUiMenuItem
              id="berryon-export-png"
              label={i18n.t("canvas:contextMenu.exportPng")}
              onSelect={async () => {
                try {
                  await exportImageVariant(exportSource.url, exportSource.filename, "image/png");
                } catch {
                  toast.error(i18n.t("canvas:contextMenu.exportPngFailed"));
                }
              }}
            />
            <TldrawUiMenuItem
              id="berryon-export-jpg"
              label={i18n.t("canvas:contextMenu.exportJpg")}
              onSelect={async () => {
                try {
                  await exportImageVariant(exportSource.url, exportSource.filename, "image/jpeg");
                } catch {
                  toast.error(i18n.t("canvas:contextMenu.exportJpgFailed"));
                }
              }}
            />
            <TldrawUiMenuItem
              id="berryon-export-webp"
              label={i18n.t("canvas:contextMenu.exportWebp")}
              onSelect={async () => {
                try {
                  await exportImageVariant(exportSource.url, exportSource.filename, "image/webp");
                } catch {
                  toast.error(i18n.t("canvas:contextMenu.exportWebpFailed"));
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
    <TldrawUiMenuSubmenu id="berryon-layer" label={i18n.t("canvas:contextMenu.layer")} size="small">
      <TldrawUiMenuGroup id="berryon-layer-group">
        <TldrawUiMenuItem
          id="berryon-layer-front"
          label={i18n.t("canvas:contextMenu.bringToFront")}
          disabled={!hasSelection}
          onSelect={() => {
            editor.bringToFront(selectedShapeIds);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-layer-forward"
          label={i18n.t("canvas:contextMenu.bringForward")}
          disabled={!hasSelection}
          onSelect={() => {
            editor.bringForward(selectedShapeIds);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-layer-backward"
          label={i18n.t("canvas:contextMenu.sendBackward")}
          disabled={!hasSelection}
          onSelect={() => {
            editor.sendBackward(selectedShapeIds);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-layer-back"
          label={i18n.t("canvas:contextMenu.sendToBack")}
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
            id="berryon-add-text"
            label={i18n.t("canvas:contextMenu.addText")}
            iconLeft={<TextTIcon />}
            onSelect={() => {
              editor.setCurrentTool("text");
            }}
          />
          <TldrawUiMenuItem
            id="berryon-add-sticky-note"
            label={i18n.t("canvas:contextMenu.addStickyNote")}
            iconLeft={<NoteIcon />}
            onSelect={() => {
              const point = editor.inputs.currentPagePoint;
              editor.createShape({
                type: STICKY_NOTE_SHAPE_TYPE,
                x: point.x - 100,
                y: point.y - 100,
              });
            }}
          />
          <TldrawUiMenuItem
            id="berryon-generate-image"
            label={i18n.t("canvas:contextMenu.generateImage")}
            iconLeft={<ImageIcon />}
            onSelect={() => {
              createDraftMediaCard(editor, "image", { pagePoint: editor.inputs.currentPagePoint });
            }}
          />
          <TldrawUiMenuItem
            id="berryon-generate-video"
            label={i18n.t("canvas:contextMenu.generateVideo")}
            iconLeft={<VideoCameraIcon />}
            onSelect={() => {
              createDraftMediaCard(editor, "video", { pagePoint: editor.inputs.currentPagePoint });
            }}
          />
          <TldrawUiMenuItem
            id="berryon-upload-media"
            label={i18n.t("canvas:contextMenu.uploadMedia")}
            iconLeft={<UploadSimpleIcon />}
            onSelect={() => openCanvasUploadPicker(editor, editor.inputs.currentPagePoint)}
          />
        </TldrawUiMenuGroup>
        <TldrawUiMenuGroup id="berryon-canvas-clipboard">
          <PasteMenuItem />
        </TldrawUiMenuGroup>
        <TldrawUiMenuGroup id="berryon-canvas-select">
          <SelectAllMenuItem />
        </TldrawUiMenuGroup>
        <TldrawUiMenuGroup id="berryon-canvas-snap">
          <ToggleSnapModeItem />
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
        <TldrawUiMenuGroup id="berryon-shape-group">
          <GroupMenuItem />
          <UngroupMenuItem />
        </TldrawUiMenuGroup>
        <TldrawUiMenuGroup id="berryon-shape-snap">
          <ToggleSnapModeItem />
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
      <TldrawUiMenuGroup id="berryon-generic-group">
        <GroupMenuItem />
        <UngroupMenuItem />
      </TldrawUiMenuGroup>
      <TldrawUiMenuGroup id="berryon-generic-snap">
        <ToggleSnapModeItem />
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
