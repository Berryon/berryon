import {
  ImageIcon,
  NoteIcon,
  TextTIcon,
  UploadSimpleIcon,
  VideoCameraIcon,
} from "@phosphor-icons/react";
import { useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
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
import { useSaveFromCanvas } from "@/hooks/use-assets";
import {
  flipSelectedImageShapes,
  mergeSelectedShapes,
  toggleSelectedLayersHidden,
  toggleSelectedLayersLocked,
} from "@/hooks/use-keyboard-shortcuts";
import { i18n } from "@/i18n";
import { exportCanvasImage } from "@/lib/canvas-artwork-export";
import { applyAutoLayoutToSelectedShapes } from "@/lib/canvas-auto-layout";
import { duplicateShapesWithOffset } from "@/lib/canvas-duplicate";
import { requestComposerReference } from "@/lib/canvas-events";
import {
  activateCanvasTextTool,
  editableSiblings,
  reorderLayers,
  selectContextTarget,
} from "@/lib/canvas-layer-actions";
import { downloadFileWithFallback, type ImageExportFormat } from "@/lib/download-utils";
import type { ImageMeta } from "@/lib/image-assets";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { STICKY_NOTE_SHAPE_TYPE } from "@/lib/shapes/sticky-note/sticky-note-types";
import { STORYBOARD_TABLE_TYPE } from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { createDraftMediaCard, openCanvasUploadPicker } from "./canvas-media-card";
import { getCanvasReferenceImage } from "./chat-composer-references";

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

function ExportMenuItem({ shape }: { shape: TLShape | null }) {
  const editor = useEditor();
  const exportSource = getMediaExportSource(editor, shape);

  if (!shape || !exportSource) return null;

  const exportVariant = async (format: ImageExportFormat, failureMessageKey: string) => {
    if (
      !(await exportCanvasImage(editor, shape.id, exportSource.url, exportSource.filename, format))
    )
      toast.error(i18n.t(failureMessageKey));
  };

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
                await exportVariant("png", "canvas:contextMenu.exportPngFailed");
              }}
            />
            <TldrawUiMenuItem
              id="berryon-export-jpg"
              label={i18n.t("canvas:contextMenu.exportJpg")}
              onSelect={async () => {
                await exportVariant("jpg", "canvas:contextMenu.exportJpgFailed");
              }}
            />
            <TldrawUiMenuItem
              id="berryon-export-webp"
              label={i18n.t("canvas:contextMenu.exportWebp")}
              onSelect={async () => {
                await exportVariant("webp", "canvas:contextMenu.exportWebpFailed");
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
          kbd="]"
          disabled={!hasSelection}
          onSelect={() => {
            reorderLayers(editor, "front", selectedShapeIds);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-layer-forward"
          label={i18n.t("canvas:contextMenu.bringForward")}
          kbd="$]"
          disabled={!hasSelection}
          onSelect={() => {
            reorderLayers(editor, "forward", selectedShapeIds);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-layer-backward"
          label={i18n.t("canvas:contextMenu.sendBackward")}
          kbd="$["
          disabled={!hasSelection}
          onSelect={() => {
            reorderLayers(editor, "backward", selectedShapeIds);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-layer-back"
          label={i18n.t(inGroup ? "canvas:layers.backInGroup" : "canvas:contextMenu.sendToBack")}
          kbd="["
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
  const { t } = useTranslation("canvas");
  const saveFromCanvas = useSaveFromCanvas();
  const projectId = useAIStore((s) => s.projectId);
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
  const selectedShapes = useValue(
    "berryon-context-selected-shapes",
    () => editor.getSelectedShapes(),
    [editor],
  );
  const isReadonly = useValue("berryon-context-readonly", () => editor.getIsReadonly(), [editor]);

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

  const selectedShapeIds = selectedShapes.map((shape) => shape.id);
  const hasUnlockedSelection =
    !isReadonly && selectedShapes.some((shape) => !editor.isShapeOrAncestorLocked(shape));
  const canAddToChat = Boolean(target.shape && getCanvasReferenceImage(editor, target.shape.id));
  const targetMeta = target.shape?.meta as Partial<ImageMeta> | undefined;
  const saveableImageId =
    target.shape?.type === "image" && typeof targetMeta?.imageId === "string"
      ? targetMeta.imageId
      : null;
  const canAutoLayout = !isReadonly && selectedShapes.length >= 2;
  const canMerge = !isReadonly && Boolean(projectId) && selectedShapes.length >= 2;
  const allHidden =
    selectedShapes.length > 0 && selectedShapes.every((shape) => shape.opacity === 0);
  const allLocked = selectedShapes.length > 0 && selectedShapes.every((shape) => shape.isLocked);
  const canFlipImages =
    !isReadonly &&
    selectedShapes.some(
      (shape) => shape.type === "image" && !editor.isShapeOrAncestorLocked(shape),
    );

  const handleAddToChat = () => {
    if (!target.shape) return;
    const shapeId = target.shape.id;
    const wasOpen = useAgentStore.getState().isOpen;
    useAgentStore.getState().openPanel();
    if (wasOpen) {
      requestComposerReference(shapeId);
    } else {
      window.setTimeout(() => requestComposerReference(shapeId), 50);
    }
  };

  return (
    <>
      <TldrawUiMenuGroup id="berryon-shape-actions">
        {target.kind === "image" || target.kind === "video" ? (
          <ExportMenuItem shape={target.shape} />
        ) : null}
        <TldrawUiMenuItem
          id="berryon-add-to-chat"
          label={t("shortcutsMenus.addToChat")}
          disabled={!canAddToChat}
          readonlyOk
          onSelect={handleAddToChat}
        />
        <TldrawUiMenuItem
          id="berryon-save-to-assets"
          label={t("shortcutsMenus.saveToAssets")}
          disabled={!saveableImageId || saveFromCanvas.isPending}
          readonlyOk
          onSelect={() => {
            if (!saveableImageId) return;
            saveFromCanvas.mutate({
              aiImageId: saveableImageId,
              title: targetMeta?.name?.trim() || undefined,
            });
          }}
        />
      </TldrawUiMenuGroup>

      <TldrawUiMenuGroup id="berryon-shape-clipboard">
        <TldrawUiMenuActionItem actionId="cut" disabled={!hasUnlockedSelection} />
        <TldrawUiMenuActionItem actionId="copy" />
        <PasteMenuItem />
        <TldrawUiMenuItem
          id="berryon-duplicate"
          label={t("shortcutsMenus.duplicate")}
          kbd="$d"
          disabled={!hasUnlockedSelection}
          onSelect={() => duplicateShapesWithOffset(editor, selectedShapeIds)}
        />
      </TldrawUiMenuGroup>

      <TldrawUiMenuGroup id="berryon-shape-layer">
        <LayerMenu />
        <GroupMenuItem />
        <UngroupMenuItem />
        <TldrawUiMenuItem
          id="berryon-auto-layout"
          label={t("shortcutsMenus.autoLayout")}
          kbd="!a"
          disabled={!canAutoLayout}
          onSelect={() => {
            applyAutoLayoutToSelectedShapes(editor);
          }}
        />
        <TldrawUiMenuItem
          id="berryon-merge-layers"
          label={t("shortcutsMenus.mergeLayers")}
          kbd="$e"
          disabled={!canMerge}
          onSelect={() => {
            mergeSelectedShapes(editor);
          }}
        />
      </TldrawUiMenuGroup>

      <TldrawUiMenuGroup id="berryon-shape-transform">
        <TldrawUiMenuItem
          id="berryon-toggle-visibility"
          label={t(allHidden ? "shortcutsMenus.showLayer" : "shortcutsMenus.hideLayer")}
          kbd="$!h"
          disabled={selectedShapeIds.length === 0 || isReadonly}
          onSelect={() => toggleSelectedLayersHidden(editor)}
        />
        <TldrawUiMenuItem
          id="berryon-toggle-lock"
          label={t(allLocked ? "shortcutsMenus.unlockLayer" : "shortcutsMenus.lockLayer")}
          kbd="$!l"
          disabled={selectedShapeIds.length === 0 || isReadonly}
          onSelect={() => toggleSelectedLayersLocked(editor)}
        />
        <TldrawUiMenuItem
          id="berryon-flip-horizontal"
          label={t("shortcutsMenus.flipHorizontal")}
          kbd="!h"
          disabled={!canFlipImages}
          onSelect={() => flipSelectedImageShapes(editor, "flipX")}
        />
        <TldrawUiMenuItem
          id="berryon-flip-vertical"
          label={t("shortcutsMenus.flipVertical")}
          kbd="!v"
          disabled={!canFlipImages}
          onSelect={() => flipSelectedImageShapes(editor, "flipY")}
        />
      </TldrawUiMenuGroup>

      <TldrawUiMenuGroup id="berryon-shape-snap">
        <ToggleSnapModeItem />
      </TldrawUiMenuGroup>

      <TldrawUiMenuGroup id="berryon-shape-delete">
        <TldrawUiMenuActionItem actionId="delete" disabled={!hasUnlockedSelection} />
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
