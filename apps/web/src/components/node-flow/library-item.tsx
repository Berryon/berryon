import { DotsThreeIcon, ImageIcon, VideoCameraIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAssetDimensionBackfill } from "@/components/assets/use-asset-dimension-backfill";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { type DropPoint, LibraryMedia } from "./library-media";
import type { NodeFlowLibraryAsset } from "./library-types";
import type { LibraryAssetActions, NodeFlowLibraryAssetAction } from "./use-library-asset-actions";
import { nodeFlowWheelGuard } from "./wheel-guard";

export function NodeFlowLibraryItem({
  asset,
  path,
  disabled,
  inserting,
  onInsert,
  actions,
}: {
  asset: NodeFlowLibraryAsset;
  path?: string;
  disabled?: boolean;
  inserting?: boolean;
  onInsert: (asset: NodeFlowLibraryAsset, point?: DropPoint) => void;
  actions?: LibraryAssetActions;
}) {
  const { t, i18n } = useTranslation("nodeFlow");
  const [open, setOpen] = useState(false);
  const Icon = asset.type === "video" ? VideoCameraIcon : ImageIcon;
  const renaming = actions?.state?.asset.id === asset.id && actions.state.action === "rename";
  const beginAction = (action: NodeFlowLibraryAssetAction) => {
    actions?.begin(action, asset);
  };
  const createdAt =
    asset.createdAt && Number.isFinite(Date.parse(asset.createdAt))
      ? new Date(asset.createdAt).toLocaleString(i18n.resolvedLanguage)
      : null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="relative">
          {renaming && actions?.state ? (
            <LibraryInlineRename key={actions.state.id} actions={actions} />
          ) : (
            <LibraryMedia
              src={asset.r2Url}
              title={asset.title}
              cover={asset.thumbnailR2Url}
              mediaType={asset.type}
              label={t("library.insertAsset", { title: asset.title })}
              disabled={disabled || inserting}
              onInsert={(point) => onInsert(asset, point)}
            >
              {asset.type === "video" && (
                <VideoCameraIcon className="absolute right-1 bottom-1 size-4 rounded bg-background/70" />
              )}
              {inserting && (
                <span className="absolute inset-0 grid place-items-center bg-background/70 text-xs">
                  {t("library.inserting")}
                </span>
              )}
            </LibraryMedia>
          )}
          {actions && !renaming && (
            <DropdownMenu modal={false} handoffScope={asset.id}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute top-1 right-1 size-7 bg-popover/90 pointer-fine:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100"
                  disabled={disabled || inserting}
                  aria-label={t("library.actions.more")}
                >
                  <DotsThreeIcon size={18} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={4} ref={nodeFlowWheelGuard}>
                <DropdownMenuItem
                  className="max-w-[min(256px,80vw)]"
                  onSelectAfterClose={() => setOpen(true)}
                >
                  <span className="truncate">{t("library.preview", { title: asset.title })}</span>
                </DropdownMenuItem>
                {(["rename", "move", "duplicate", "download"] as const).map((action) => (
                  <DropdownMenuItem key={action} onSelectAfterClose={() => beginAction(action)}>
                    {t(`library.actions.${action}`)}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelectAfterClose={() => beginAction("delete")}
                >
                  {t("library.actions.delete")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </PopoverAnchor>
      <PopoverContent
        ref={nodeFlowWheelGuard}
        side="right"
        align="start"
        sideOffset={8}
        className="w-[min(300px,calc(100vw-24px))] space-y-3 rounded-2xl p-3 nodrag nopan nowheel"
        aria-label={t("library.preview", { title: asset.title })}
        collisionPadding={12}
      >
        <LibraryPreview key={`${asset.id}:${asset.r2Url}:${asset.type}`} asset={asset} />
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[13px] font-medium" title={asset.title}>
              {asset.title}
            </p>
            <Icon size={14} aria-hidden />
          </div>
          {createdAt && (
            <p className="truncate text-xs text-muted-foreground">
              {t("library.createdAt")} <time dateTime={asset.createdAt}>{createdAt}</time>
            </p>
          )}
          {path && <p className="truncate text-xs text-muted-foreground">{path}</p>}
          <Button
            type="button"
            className="w-full"
            variant="secondary"
            disabled={disabled || inserting}
            aria-busy={inserting || undefined}
            onClick={() => {
              if (!disabled && !inserting) {
                setOpen(false);
                onInsert(asset);
              }
            }}
          >
            {inserting ? t("library.inserting") : t("library.applyToCanvas")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function LibraryInlineRename({ actions }: { actions: LibraryAssetActions }) {
  const { t } = useTranslation("nodeFlow");
  const state = actions.state!;
  const [title, setTitle] = useState(state.asset.title);
  return (
    <form
      className="text-xs"
      onSubmit={(event) => {
        event.preventDefault();
        void actions.submit({ title });
      }}
    >
      <Input
        autoFocus
        value={title}
        maxLength={255}
        disabled={state.pending}
        aria-label={t("library.actions.renameLabel")}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") {
            event.preventDefault();
            actions.cancel();
          }
        }}
      />
      {state.message && <span role="alert">{t(state.message)}</span>}
    </form>
  );
}

function LibraryPreview({ asset }: { asset: NodeFlowLibraryAsset }) {
  const { t } = useTranslation("nodeFlow");
  const backfillDimensions = useAssetDimensionBackfill();
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <div className="grid max-h-[40vh] place-items-center overflow-hidden rounded-lg bg-muted text-xs [&>img]:max-h-[40vh] [&>video]:max-h-[40vh]">
      {status !== "failed" &&
        (asset.type === "image" ? (
          <CdnImage
            key={attempt}
            src={asset.r2Url}
            alt={asset.title}
            onLoad={(event) => {
              setStatus("ready");
              backfillDimensions(
                asset,
                event.currentTarget.naturalWidth,
                event.currentTarget.naturalHeight,
              );
            }}
            onError={() => setStatus("failed")}
          />
        ) : (
          <video
            key={attempt}
            src={asset.r2Url}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            aria-label={t("library.preview", { title: asset.title })}
            onLoadedData={() => setStatus("ready")}
            onError={() => setStatus("failed")}
          />
        ))}
      {status === "loading" && <p role="status">{t("library.previewLoading")}</p>}
      {status === "failed" && (
        <div role="alert" className="p-4 text-xs text-destructive">
          <p>{t("library.previewFailed")}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setStatus("loading");
              setAttempt((value) => value + 1);
            }}
          >
            {t("library.retryPreview")}
          </Button>
        </div>
      )}
    </div>
  );
}
