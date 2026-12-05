import { DotsThreeIcon, ImageIcon, VideoCameraIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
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
import type { NodeFlowLibraryAsset } from "./library-types";
import type { LibraryAssetActions, NodeFlowLibraryAssetAction } from "./use-library-asset-actions";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./library-item.css";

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
  onInsert: (asset: NodeFlowLibraryAsset) => void;
  actions?: LibraryAssetActions;
}) {
  const { t, i18n } = useTranslation("nodeFlow");
  const backfillDimensions = useAssetDimensionBackfill();
  const [open, setOpen] = useState(false);
  const [failedThumbnail, setFailedThumbnail] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const row = useRef<HTMLButtonElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const actionRequested = useRef(false);
  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => {
      const focused = document.activeElement;
      if (!row.current?.contains(focused) && !preview.current?.contains(focused)) setOpen(false);
    }, 120);
  };
  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );
  const Icon = asset.type === "video" ? VideoCameraIcon : ImageIcon;
  const renaming = actions?.state?.asset.id === asset.id && actions.state.action === "rename";
  const beginAction = (action: NodeFlowLibraryAssetAction) => {
    cancelClose();
    setOpen(false);
    actionRequested.current = actions?.begin(action, asset) === true;
  };
  const createdAt =
    asset.createdAt && Number.isFinite(Date.parse(asset.createdAt))
      ? new Date(asset.createdAt).toLocaleString(i18n.resolvedLanguage)
      : null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="nf-library-item-row">
          {renaming && actions?.state ? (
            <LibraryInlineRename key={actions.state.id} actions={actions} />
          ) : (
            <Button
              ref={row}
              type="button"
              variant="ghost"
              className="nf-library-item"
              data-path={path ? true : undefined}
              disabled={disabled || inserting}
              aria-label={t("library.insertAsset", { title: asset.title })}
              aria-busy={inserting || undefined}
              aria-haspopup="dialog"
              aria-expanded={open}
              onMouseEnter={() => {
                cancelClose();
                setOpen(true);
              }}
              onMouseLeave={scheduleClose}
              onFocus={() => {
                cancelClose();
                setOpen(true);
              }}
              onBlur={scheduleClose}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight" && open) {
                  event.preventDefault();
                  event.stopPropagation();
                  preview.current?.querySelector<HTMLButtonElement>("button")?.focus();
                }
              }}
              onClick={() => {
                if (!disabled && !inserting) onInsert(asset);
              }}
            >
              {asset.type === "image" && failedThumbnail !== asset.r2Url ? (
                <CdnImage
                  src={asset.r2Url}
                  alt=""
                  className="nf-library-item-thumbnail"
                  onLoad={(event) =>
                    backfillDimensions(
                      asset,
                      event.currentTarget.naturalWidth,
                      event.currentTarget.naturalHeight,
                    )
                  }
                  onError={() => setFailedThumbnail(asset.r2Url)}
                />
              ) : (
                <Icon size={16} aria-hidden />
              )}
              <span className="nf-library-item-text">
                <span className="nf-library-item-name">{asset.title}</span>
                {path && <span className="nf-library-item-path">{path}</span>}
              </span>
              {inserting && (
                <span className="nf-library-item-pending">{t("library.inserting")}</span>
              )}
            </Button>
          )}
          {actions && !renaming && (
            <DropdownMenu
              modal={false}
              onOpenChange={(value) => {
                if (value) {
                  actionRequested.current = false;
                  cancelClose();
                  setOpen(false);
                }
              }}
            >
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="nf-library-item-more"
                  disabled={disabled || inserting}
                  aria-label={t("library.actions.more")}
                >
                  <DotsThreeIcon size={18} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={4}
                ref={nodeFlowWheelGuard}
                onCloseAutoFocus={(event) => {
                  if (actionRequested.current) event.preventDefault();
                }}
              >
                {(["rename", "move", "duplicate", "download"] as const).map((action) => (
                  <DropdownMenuItem key={action} onSelect={() => beginAction(action)}>
                    {t(`library.actions.${action}`)}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={() => beginAction("delete")}
                >
                  {t("library.actions.delete")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </PopoverAnchor>
      <PopoverContent
        ref={(element) => {
          preview.current = element;
          return nodeFlowWheelGuard(element);
        }}
        side="right"
        align="start"
        sideOffset={8}
        className="nf-library-preview nodrag nopan nowheel"
        aria-label={t("library.preview", { title: asset.title })}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onMouseEnter={cancelClose}
        onMouseLeave={scheduleClose}
        onFocusCapture={cancelClose}
        onBlurCapture={scheduleClose}
      >
        <LibraryPreview key={`${asset.id}:${asset.r2Url}:${asset.type}`} asset={asset} />
        <div className="nf-library-preview-details">
          <div className="nf-library-preview-heading">
            <p className="nf-library-preview-title" title={asset.title}>
              {asset.title}
            </p>
            <Icon size={14} aria-hidden />
          </div>
          {createdAt && (
            <p className="nf-library-preview-path">
              {t("library.createdAt")} <time dateTime={asset.createdAt}>{createdAt}</time>
            </p>
          )}
          {path && <p className="nf-library-preview-path">{path}</p>}
          <Button
            type="button"
            className="nf-library-preview-apply"
            disabled={disabled || inserting}
            aria-busy={inserting || undefined}
            onClick={() => {
              if (!disabled && !inserting) onInsert(asset);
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
      className="nf-library-inline-rename"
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
    <div className="nf-library-preview-media">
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
        <div role="alert" className="nf-library-preview-error">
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
