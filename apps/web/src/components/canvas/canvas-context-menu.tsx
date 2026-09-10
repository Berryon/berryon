import {
  ImageIcon,
  NoteIcon,
  TextTIcon,
  UploadSimpleIcon,
  VideoCameraIcon,
} from "@phosphor-icons/react";
import { useLayoutEffect, useState } from "react";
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
import { i18n } from "@/i18n";
import {
  activateCanvasTextTool,
  editableSiblings,
  reorderLayers,
  selectContextTarget,
} from "@/lib/canvas-layer-actions";
import {
  downloadFileWithFallback,
  exportImageAsFormatWithFallback,
  type ImageExportFormat,
} from "@/lib/download-utils";
import type { ImageMeta } from "@/lib/image-assets";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { STICKY_NOTE_SHAPE_TYPE } from "@/lib/shapes/sticky-note/sticky-note-types";
import { STORYBOARD_TABLE_TYPE } from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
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
  const shapeAtPoint = editor.getOnlySelectedShape();

  if (editor.getSelectedShapeIds().length > 1) return { kind: "shape", shape: null };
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

async function exportImageVariant(
  url: string,
  filename: string,
  format: ImageExportFormat,
  failureMessageKey: string,
) {
  const result = await exportImageAsFormatWithFallback(url, filename, format);
  if (!result.success) {
    toast.error(i18n.t(failureMessageKey));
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
            await downloadFileWithFallback(exportSource.url, exportSource.filename);
          }}
        />
        {exportSource.mediaType === "image" && (
          <>
            <TldrawUiMenuItem
              id="berryon-export-png"
              label={i18n.t("canvas:contextMenu.exportPng")}
              onSelect={async () => {
                await exportImageVariant(
                  exportSource.url,
                  exportSource.filename,
                  "png",
                  "canvas:contextMenu.exportPngFailed",
                );
              }}
            />
            <TldrawUiMenuItem
              id="berryon-export-jpg"
              label={i18n.t("canvas:contextMenu.exportJpg")}
              onSelect={async () => {
                await exportImageVariant(
                  exportSource.url,
                  exportSource.filename,
                  "jpg",
                  "canvas:contextMenu.exportJpgFailed",
                );
              }}
            />
            <TldrawUiMenuItem
              id="berryon-export-webp"
              label={i18n.t("canvas:contextMenu.exportWebp")}
              onSelect={async () => {
                await exportImageVariant(
                  exportSource.url,
                  exportSource.filename,
                  "webp",
                  "canvas:contextMenu.exportWebpFailed",
                );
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

  const hasSelection = editableSiblings(editor, selectedShapeIds);
  const inGroup =
    editor.getShape(editor.getSelectedShapes()[0]?.parentId ?? editor.getCurrentPageId())?.type ===
    "group";

  return (
    <TldrawUiMenuSubmenu id="berryon-layer" label={i18n.t("canvas:contextMenu.layer")} size="small">
      <TldrawUiMenuGroup id="berryon-layer-group">
        <TldrawUiMenuItem
          id="berryon-view-in-layers"
          label={i18n.t("canvas:layers.viewInLayers")}
          onSelect={() => useCanvasRailStore.getState().requestPanel("layers")}
        />
        <TldrawUiMenuItem
          id="berryon-layer-front"
          label={i18n.t(inGroup ? "canvas:layers.frontInGroup" : "canvas:contextMenu.bringToFront")}
          disabled={!hasSelection}
          onSelect={() => {
            reorderLayers(editor, "front", selectedShapeIds);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-layer-forward"
          label={i18n.t("canvas:contextMenu.bringForward")}
          disabled={!hasSelection}
          onSelect={() => {
            reorderLayers(editor, "forward", selectedShapeIds);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-layer-backward"
          label={i18n.t("canvas:contextMenu.sendBackward")}
          disabled={!hasSelection}
          onSelect={() => {
            reorderLayers(editor, "backward", selectedShapeIds);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-layer-back"
          label={i18n.t(inGroup ? "canvas:layers.backInGroup" : "canvas:contextMenu.sendToBack")}
          disabled={!hasSelection}
          onSelect={() => {
            reorderLayers(editor, "back", selectedShapeIds);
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
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    selectContextTarget(editor);
    setReady(true);
  }, [editor]);
  const target = useValue("berryon-context-target", () => getContextTarget(editor), [editor]);
  if (!ready) return null;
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
              activateCanvasTextTool(editor);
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
