import {
  ImageIcon,
  PaletteIcon,
  TextAaIcon,
  UploadSimpleIcon,
  VideoCameraIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { BrandBrief } from "@repo/shared";
import { type DragEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type Editor, type TLAssetId, type TLShapeId, useEditor, useValue } from "tldraw";
import type { AssetLibraryItem } from "@/components/assets/types";
import { CdnImage } from "@/components/common/cdn-image";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import { useAssetList, useCopyAssetToCanvas } from "@/hooks/use-assets";
import { requestCanvasSave } from "@/lib/canvas-events";
import { selectAndFocusCanvasShape } from "@/lib/canvas-shape-focus";
import { addImageFromUrl, addVideoFromUrl } from "@/lib/image-assets";
import { isComposingKey } from "@/lib/ime-keyboard";
import { cn } from "@/lib/utils";
import { type LeftResourcePanel, useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { openCanvasUploadPicker } from "./canvas-media-card";
import { CANVAS_MEDIA_DRAG_TYPE, getCanvasDropPagePoint } from "./generation-task-panel";

interface ReferenceItem {
  id: TLShapeId;
  name: string;
  src: string;
  mediaType: "image" | "video";
}

function readReferenceItems(editor: Editor): ReferenceItem[] {
  const items: ReferenceItem[] = [];
  for (const shape of editor.getCurrentPageShapesSorted()) {
    if (shape.type !== "image" && shape.type !== "video") continue;
    const meta = shape.meta as Record<string, unknown>;
    if (meta.source !== "uploaded") continue;
    const assetId = (shape.props as { assetId?: TLAssetId | null }).assetId;
    const src = assetId
      ? (editor.getAsset(assetId)?.props as { src?: string | null } | undefined)?.src
      : null;
    if (!src || src.startsWith("asset:")) continue;
    items.push({
      id: shape.id,
      name: typeof meta.name === "string" ? meta.name : "",
      src,
      mediaType: shape.type,
    });
  }
  return items.reverse();
}

function Thumb({ src, mediaType }: { src: string; mediaType: "image" | "video" | string }) {
  return (
    <MediaThumbnail
      src={src}
      mediaType={mediaType}
      imagePreset="thumb"
      videoPreset="thumb"
      alt=""
      className="h-full w-full object-cover"
      loading="lazy"
      decoding="async"
    />
  );
}

function ReferencePanel({ editor }: { editor: Editor }) {
  const { t } = useTranslation("canvas");
  const [dragOver, setDragOver] = useState(false);
  const items = useValue("reference images", () => readReferenceItems(editor), [editor]);

  const duplicateAt = async (item: ReferenceItem, event: DragEvent<HTMLElement>) => {
    const position = getCanvasDropPagePoint(editor, event);
    if (!position) return;
    const add = item.mediaType === "video" ? addVideoFromUrl : addImageFromUrl;
    try {
      await add(editor, item.src, { source: "uploaded", name: item.name }, { position });
      requestCanvasSave();
    } catch {
      toast.error(t("workspaceDrawers.resources.addFailed"));
    }
  };

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => openCanvasUploadPicker(editor)}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          const files = Array.from(event.dataTransfer.files).filter(
            (file) => file.type.startsWith("image/") || file.type.startsWith("video/"),
          );
          if (!files.length) return;
          void editor.putExternalContent({
            type: "files",
            files,
            point: editor.getViewportPageBounds().center,
          });
        }}
        className={cn(
          "flex w-full flex-col items-center gap-1.5 rounded-[12px] border border-dashed px-3 py-5 text-center transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring",
          dragOver
            ? "border-primary bg-primary/8"
            : "border-border/80 hover:border-foreground/30 hover:bg-accent/40",
        )}
      >
        <UploadSimpleIcon className="h-5 w-5 text-muted-foreground" />
        <span className="text-[12px] font-medium text-foreground">
          {t("workspaceDrawers.resources.uploadTitle")}
        </span>
        <span className="text-[11px] text-muted-foreground">
          {t("workspaceDrawers.resources.uploadHint")}
        </span>
      </button>
      {items.length === 0 ? (
        <p className="px-1 text-[11px] leading-4 text-muted-foreground">
          {t("workspaceDrawers.resources.referenceEmpty")}
        </p>
      ) : (
        <>
          <p className="px-1 text-[10px] text-muted-foreground/80">
            {t("workspaceDrawers.resources.dragHint")}
          </p>
          <ul className="grid grid-cols-3 gap-1.5">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  draggable
                  title={item.name}
                  aria-label={item.name || t("workspaceDrawers.resources.reference")}
                  onClick={() => selectAndFocusCanvasShape(editor, item.id)}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "copy";
                    event.dataTransfer.setData(CANVAS_MEDIA_DRAG_TYPE, JSON.stringify(item));
                  }}
                  onDragEnd={(event) => void duplicateAt(item, event)}
                  className="relative aspect-square w-full overflow-hidden rounded-[8px] bg-muted/50 ring-offset-popover transition-shadow hover:ring-2 hover:ring-foreground/25 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Thumb src={item.src} mediaType={item.mediaType} />
                  {item.mediaType === "video" ? (
                    <VideoCameraIcon className="absolute right-1 bottom-1 h-3 w-3 text-white drop-shadow" />
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function BrandKitSection({ brandBrief }: { brandBrief: BrandBrief | null | undefined }) {
  const { t } = useTranslation("canvas");
  if (!brandBrief) {
    return (
      <p className="rounded-[10px] bg-muted/35 px-3 py-3 text-[11px] text-muted-foreground">
        {t("workspaceDrawers.resources.brandKitEmpty")}
      </p>
    );
  }
  const visual = brandBrief.visualDirection;
  const colors = [...visual.primaryColors, ...visual.secondaryColors, ...visual.neutralColors];
  const logo = brandBrief.references.find((reference) => reference.type === "logo");
  const fonts = [
    visual.typography.headlineFont,
    visual.typography.bodyFont,
    ...(visual.typography.fontFamilies ?? []),
  ].filter((font, index, all): font is string => Boolean(font) && all.indexOf(font) === index);

  return (
    <div className="space-y-3 rounded-[12px] border border-border/60 bg-background/30 p-3">
      <p className="truncate text-[13px] font-medium text-foreground">{brandBrief.identity.name}</p>
      {logo ? (
        <div>
          <p className="mb-1 text-[10px] font-medium text-muted-foreground">
            {t("workspaceDrawers.resources.logo")}
          </p>
          <div className="flex h-14 items-center justify-center rounded-[8px] bg-muted/40 p-2">
            <CdnImage
              src={logo.url}
              alt={brandBrief.identity.name}
              className="max-h-full max-w-full object-contain"
              loading="lazy"
            />
          </div>
        </div>
      ) : null}
      {colors.length > 0 ? (
        <div>
          <p className="mb-1 flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
            <PaletteIcon className="h-3 w-3" />
            {t("workspaceDrawers.resources.palette")}
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {colors.map((color) => (
              <li key={`${color.hex}-${color.name ?? ""}`}>
                <button
                  type="button"
                  title={color.name ? `${color.name} · ${color.hex}` : color.hex}
                  aria-label={color.name ? `${color.name} ${color.hex}` : color.hex}
                  onClick={() => {
                    if (navigator.clipboard) {
                      void navigator.clipboard.writeText(color.hex).then(
                        () => undefined,
                        () => undefined,
                      );
                    }
                  }}
                  className="h-6 w-6 rounded-full border border-border/70 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  style={{ backgroundColor: color.hex }}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {fonts.length > 0 ? (
        <div>
          <p className="mb-1 flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
            <TextAaIcon className="h-3 w-3" />
            {t("workspaceDrawers.resources.typography")}
          </p>
          <p className="text-[12px] text-foreground">{fonts.join(" · ")}</p>
        </div>
      ) : null}
    </div>
  );
}

function SavedAssetsSection({ editor, projectId }: { editor: Editor; projectId: string }) {
  const { t } = useTranslation("canvas");
  const assets = useAssetList({});
  const copyAssetToCanvas = useCopyAssetToCanvas();
  const [busyId, setBusyId] = useState<string | null>(null);
  const items = (assets.data?.items ?? []).filter(
    (asset: AssetLibraryItem) => (asset.type === "image" || asset.type === "video") && asset.r2Url,
  );

  const insert = async (asset: AssetLibraryItem, position?: { x: number; y: number }) => {
    if (!projectId || busyId) return;
    setBusyId(asset.id);
    try {
      const media = await copyAssetToCanvas.mutateAsync({ assetId: asset.id, projectId });
      const meta = { name: asset.title, imageId: media.id };
      const add = asset.type === "video" ? addVideoFromUrl : addImageFromUrl;
      await add(editor, media.r2Url, meta, position ? { position } : undefined);
      requestCanvasSave();
    } catch {
      toast.error(t("workspaceDrawers.resources.addFailed"));
    } finally {
      setBusyId(null);
    }
  };

  if (assets.isPending) {
    return (
      <p className="px-1 py-4 text-[11px] text-muted-foreground">
        {t("workspaceDrawers.resources.loading")}
      </p>
    );
  }
  if (items.length === 0) {
    return (
      <p className="px-1 py-2 text-[11px] text-muted-foreground">
        {t("workspaceDrawers.resources.assetsEmpty")}
      </p>
    );
  }
  return (
    <>
      <p className="mb-1.5 px-1 text-[10px] text-muted-foreground/80">
        {t("workspaceDrawers.resources.dragHint")}
      </p>
      <ul className="grid grid-cols-3 gap-1.5">
        {items.map((asset) => (
          <li key={asset.id}>
            <button
              type="button"
              draggable
              disabled={busyId === asset.id}
              title={asset.title}
              aria-label={asset.title}
              onClick={() => void insert(asset)}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "copy";
                event.dataTransfer.setData(CANVAS_MEDIA_DRAG_TYPE, JSON.stringify(asset));
              }}
              onDragEnd={(event) => {
                const position = getCanvasDropPagePoint(editor, event);
                if (position) void insert(asset, position);
              }}
              className="relative aspect-square w-full overflow-hidden rounded-[8px] bg-muted/50 transition-shadow hover:ring-2 hover:ring-foreground/25 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              <Thumb src={asset.thumbnailR2Url ?? asset.r2Url ?? ""} mediaType={asset.type} />
              {asset.type === "video" ? (
                <VideoCameraIcon className="absolute right-1 bottom-1 h-3 w-3 text-white drop-shadow" />
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Left resource drawer, docked against the left Agent panel when one is there. Reference keeps
 * this page's uploads to hand; Assets shows the brand kit and saved library items. Both
 * insert by click or by dragging onto the canvas.
 */
export function CanvasResourceDrawer({
  projectId,
  brandBrief,
}: {
  projectId: string;
  brandBrief?: BrandBrief | null;
}) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const leftDrawer = useCanvasRailStore((state) => state.leftDrawer);
  const setLeftDrawer = useCanvasRailStore((state) => state.setLeftDrawer);
  if (leftDrawer === null) return null;

  const tabs: Array<{ key: LeftResourcePanel; label: string; icon: typeof ImageIcon }> = [
    { key: "reference", label: t("workspaceDrawers.resources.reference"), icon: ImageIcon },
    { key: "assets", label: t("workspaceDrawers.resources.assets"), icon: PaletteIcon },
  ];

  return (
    <OverlayLayer.Provider value={250}>
      <aside
        data-canvas-resource-drawer={leftDrawer}
        aria-label={t("workspaceDrawers.resources.title")}
        className="pointer-events-auto fixed top-0 bottom-0 z-250 flex w-[320px] flex-col border-r border-border bg-popover/95 shadow-[12px_0_32px_rgba(0,0,0,0.18)] backdrop-blur-xl max-sm:w-full"
        style={{ left: "var(--agent-dock-inset, 0px)" }}
        onWheel={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (
            event.key === "Escape" &&
            !event.defaultPrevented &&
            !isComposingKey(event.nativeEvent)
          ) {
            setLeftDrawer(null);
          }
        }}
      >
        <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border/60 pr-2 pl-3">
          <div role="tablist" className="flex flex-1 items-center gap-1">
            {tabs.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={leftDrawer === key}
                onClick={() => setLeftDrawer(key)}
                className={cn(
                  "flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring",
                  leftDrawer === key
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label={t("workspaceDrawers.resources.close")}
            title={t("workspaceDrawers.resources.close")}
            onClick={() => setLeftDrawer(null)}
            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
          >
            <XIcon className="h-3.5 w-3.5" weight="bold" />
          </button>
        </div>
        <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
          {leftDrawer === "reference" ? (
            <ReferencePanel editor={editor} />
          ) : (
            <div className="space-y-4">
              <section>
                <h3 className="mb-1.5 px-1 text-[11px] font-medium text-muted-foreground">
                  {t("workspaceDrawers.resources.brandKit")}
                </h3>
                <BrandKitSection brandBrief={brandBrief} />
              </section>
              <section>
                <h3 className="mb-1.5 px-1 text-[11px] font-medium text-muted-foreground">
                  {t("workspaceDrawers.resources.savedAssets")}
                </h3>
                <SavedAssetsSection editor={editor} projectId={projectId} />
              </section>
            </div>
          )}
        </div>
      </aside>
    </OverlayLayer.Provider>
  );
}
