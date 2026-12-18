import { CursorClickIcon, ImagesIcon, PlusIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { Editor, TLShapeId } from "tldraw";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { generateNameFromFileName } from "@/lib/card-name-utils";
import type { ImageMeta } from "@/lib/image-assets";
import { isSketchBoard } from "@/lib/sketch-board";
import type { ComposerReferenceAttrs } from "./chat-composer-reference-node";
import type { RefImage } from "./reference-image-row";

export const MAX_AGENT_REFERENCE_IMAGES = 8;

export function addReferenceImages(
  current: RefImage[],
  next: RefImage[],
  limit = MAX_AGENT_REFERENCE_IMAGES,
): RefImage[] {
  const merged = [...current];
  for (const ref of next) {
    if (merged.length >= limit) break;
    if (merged.some((item) => item.id === ref.id || (ref.src && item.src === ref.src))) continue;
    merged.push(ref);
  }
  return merged;
}

export function getPendingCanvasReferences(
  selected: RefImage[],
  attached: ComposerReferenceAttrs[],
  limit = MAX_AGENT_REFERENCE_IMAGES,
): RefImage[] {
  return selected
    .filter(
      (ref) =>
        !attached.some(
          (item) =>
            item.id === ref.id ||
            (ref.src && (item.uploadedUrl || item.url) === (ref.uploadedSrc || ref.src)),
        ),
    )
    .slice(0, Math.max(0, limit - attached.length));
}

export function getCanvasReferenceImage(editor: Editor, shapeId: string): RefImage | null {
  const shape = editor.getShape(shapeId as TLShapeId);
  if (!shape) return null;
  let board = isSketchBoard(shape) ? shape : undefined;
  if (!board && shape.type !== "image") board = editor.getShapeAncestors(shape).find(isSketchBoard);
  if (board)
    return {
      id: `sketch-${board.id}`,
      src: "",
      name: board.props.name,
      locked: false,
      status: "ready",
    };
  if (shape.type !== "image") return null;

  const meta = shape.meta as ImageMeta | undefined;
  if (
    meta?.source === "draft" ||
    meta?.source === "generating" ||
    meta?.source === "uploading" ||
    meta?.source === "decomposing"
  ) {
    return null;
  }

  const assetId = (shape.props as { assetId?: string }).assetId;
  const asset = assetId ? editor.getAsset(assetId as Parameters<Editor["getAsset"]>[0]) : null;
  const src = asset?.props && typeof asset.props.src === "string" ? asset.props.src : null;
  if (!src) return null;
  const assetName =
    asset && "name" in asset.props && typeof asset.props.name === "string"
      ? asset.props.name
      : undefined;
  const name =
    meta?.name?.trim() ||
    generateNameFromFileName(meta?.originalFileName ?? assetName, "") ||
    undefined;

  return {
    id: `canvas-${shape.id}`,
    src,
    uploadedSrc: src,
    name,
    locked: false,
    status: "ready",
  };
}

export function getCanvasReferenceImages(editor: Editor): RefImage[] {
  return addReferenceImages(
    [],
    [...editor.getCurrentPageShapesSorted()]
      .reverse()
      .map((shape) => getCanvasReferenceImage(editor, String(shape.id)))
      .filter((ref): ref is RefImage => Boolean(ref)),
    Number.POSITIVE_INFINITY,
  );
}

export function getSelectedCanvasReferenceImages(
  editor: Editor,
  limit = MAX_AGENT_REFERENCE_IMAGES,
): RefImage[] {
  return addReferenceImages(
    [],
    editor
      .getSelectedShapeIds()
      .map((shapeId) => getCanvasReferenceImage(editor, String(shapeId)))
      .filter((ref): ref is RefImage => Boolean(ref)),
    limit,
  );
}

export function ComposerReferenceMenu({
  disabled,
  canUseSelectedCanvasImages,
  onUpload,
  onPickFromCanvas,
  onUseSelectedCanvasImages,
}: {
  disabled: boolean;
  canUseSelectedCanvasImages: boolean;
  onUpload: () => void;
  onPickFromCanvas: () => void;
  onUseSelectedCanvasImages: () => void;
}) {
  const { t } = useTranslation("canvas");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted/70 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-40"
          aria-label={t("chat.addReference")}
        >
          <PlusIcon className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="top"
        sideOffset={8}
        style={{ zIndex: 300 }}
        className="w-52"
      >
        <DropdownMenuItem onClick={onUpload}>
          <UploadSimpleIcon className="h-4 w-4" />
          {t("chat.uploadReference")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onPickFromCanvas}>
          <CursorClickIcon className="h-4 w-4" />
          {t("chat.pickCanvasReference")}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!canUseSelectedCanvasImages}
          onClick={onUseSelectedCanvasImages}
        >
          <ImagesIcon className="h-4 w-4" />
          {t("chat.useSelectedCanvasReferences")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
