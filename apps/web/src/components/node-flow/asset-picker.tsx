import { UploadSimpleIcon } from "@phosphor-icons/react";
import type { NodeFlowMedia } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AssetUploadInput, useAssetUpload } from "@/components/assets/asset-upload";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { quietApi, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { createAssetPickerSelection } from "./asset-picker-selection";
import { nodeFlowWheelGuard } from "./wheel-guard";

export function NodeFlowAssetPicker({
  open,
  onOpenChange,
  disabled,
  onSelect,
  selectionKey = "",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled: boolean;
  onSelect: (media: NodeFlowMedia) => void;
  selectionKey?: string;
}) {
  const { t } = useTranslation("nodeFlow");
  const { data: session, isPending: sessionPending } = useSession();
  const ownerId = !sessionPending && session?.user.id ? session.user.id : null;
  const active = open && ownerId !== null;
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["assets", "node-flow-picker", ownerId],
    enabled: active,
    retry: false,
    networkMode: "always",
    queryFn: ({ signal }) =>
      unwrap(quietApi.api.assets.list.$post({ json: { type: "image" } }, { init: { signal } })),
  });
  const [selection] = useState(createAssetPickerSelection);
  const selectionSession = selection.sync({ open, ownerId, selectionKey, disabled });
  const live = useRef({ onSelect, onOpenChange, mounted: true });
  live.current.onSelect = onSelect;
  live.current.onOpenChange = onOpenChange;
  useEffect(() => {
    live.current.mounted = true;
    return () => {
      live.current.mounted = false;
    };
  }, []);
  const changeOpen = (next: boolean) => {
    if (!next) selection.close();
    live.current.onOpenChange(next);
  };
  const choose = (media: NodeFlowMedia) => {
    if (!live.current.mounted || !selection.claim(selectionSession)) return;
    live.current.onSelect(media);
    live.current.onOpenChange(false);
  };
  const { handleFiles, isUploading, openFilePicker, inputRef } = useAssetUpload({
    accept: "image/*",
    shrinkImages: true,
    scopeKey: active && !disabled ? `${ownerId}:${selectionKey}` : null,
    onUploaded: (asset) => {
      if (!asset.r2Url) throw new Error(t("assets.uploadFailed"));
      choose({
        id: asset.id,
        url: asset.r2Url,
        width: asset.width ?? undefined,
        height: asset.height ?? undefined,
      });
    },
  });
  const items = (active ? (data?.items ?? []) : []).filter(
    (asset) => asset.type === "image" && asset.r2Url,
  );

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        ref={nodeFlowWheelGuard}
        className="nodrag nowheel overscroll-contain max-w-2xl"
        hideCloseButton
      >
        <DialogHeader>
          <DialogTitle>{t("assets.title")}</DialogTitle>
          <DialogDescription>{t("assets.description")}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!active || disabled || isUploading}
            onClick={openFilePicker}
          >
            <UploadSimpleIcon aria-hidden />
            {t(isUploading ? "assets.uploading" : "assets.upload")}
          </Button>
          <DialogClose asChild>
            <Button type="button" variant="ghost" size="sm">
              {t("close")}
            </Button>
          </DialogClose>
          <AssetUploadInput
            inputRef={inputRef}
            handleFiles={handleFiles}
            accept="image/*"
            multiple={false}
          />
        </div>
        {(sessionPending || isLoading) && (
          <p className="py-10 text-center text-sm text-muted-foreground">{t("assets.loading")}</p>
        )}
        {isError && (
          <div className="flex items-center justify-center gap-3 py-10 text-sm">
            <span role="alert">{t("assets.loadFailed")}</span>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t("retry")}
            </Button>
          </div>
        )}
        {!sessionPending && !isLoading && !isError && items.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">{t("assets.empty")}</p>
        )}
        <div className="grid max-h-[50vh] grid-cols-3 gap-3 overflow-y-auto">
          {items.map((asset) => (
            <Button
              key={asset.id}
              type="button"
              variant="outline"
              className="h-auto flex-col overflow-hidden p-0"
              disabled={!active || disabled || isUploading}
              onClick={() => {
                if (asset.r2Url)
                  choose({
                    id: asset.id,
                    url: asset.r2Url,
                    width: asset.width ?? undefined,
                    height: asset.height ?? undefined,
                  });
              }}
              aria-label={t("assets.choose", { name: asset.title })}
            >
              <CdnImage
                src={asset.r2Url ?? undefined}
                alt={asset.title}
                className="aspect-square w-full bg-background object-contain"
                loading="lazy"
              />
              <span className="w-full truncate px-2 pb-2 text-xs">{asset.title}</span>
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
