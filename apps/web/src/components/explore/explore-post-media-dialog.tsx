import { ArrowDownIcon, ArrowUpIcon, CheckIcon, StarIcon } from "@phosphor-icons/react";
import type { ExploreMediaType, ExploreWorkSummary } from "@repo/shared";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useExploreProjectMedia, useUpdateExploreAssets } from "@/hooks/use-explore";
import { cn } from "@/lib/utils";
import {
  createExploreMediaSelection,
  type ExploreMediaSelectionItem,
  getExploreCoverMediaId,
  isExploreMediaSelected,
  moveExploreSelectedMedia,
  toggleExploreMediaSelection,
} from "./explore-media-selection";

interface ExplorePostMediaDialogProps {
  work: ExploreWorkSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface PreviewMedia {
  mediaId: string;
  mediaType: ExploreMediaType;
  url: string;
  title?: string;
}

function getMediaTitle(media: { title: string | null; prompt?: string | null }) {
  return media.title ?? media.prompt ?? undefined;
}

export function ExplorePostMediaDialog({ work, open, onOpenChange }: ExplorePostMediaDialogProps) {
  const { t } = useTranslation("projects");
  const [selectedMedia, setSelectedMedia] = useState<ExploreMediaSelectionItem[]>([]);
  const [coverMediaId, setCoverMediaId] = useState<string | undefined>();
  const { data, isPending, isError } = useExploreProjectMedia({
    workId: work?.id ?? "",
    cursor: null,
    size: 50,
  });
  const updateAssets = useUpdateExploreAssets();

  const previewMediaById = useMemo(() => {
    const mediaMap = new Map<string, PreviewMedia>();
    for (const asset of data?.currentAssets ?? []) {
      mediaMap.set(asset.mediaId, {
        mediaId: asset.mediaId,
        mediaType: asset.mediaType,
        url: asset.url,
        title: asset.title ?? undefined,
      });
    }
    for (const media of data?.media ?? []) {
      mediaMap.set(media.id, {
        mediaId: media.id,
        mediaType: media.mediaType,
        url: media.url,
        title: getMediaTitle(media),
      });
    }
    return mediaMap;
  }, [data]);

  useEffect(() => {
    if (!open || !data) {
      return;
    }

    const initialSelection = createExploreMediaSelection(data.currentAssets);
    const coverAsset = data.currentAssets.find((asset) => asset.assetId === data.work.coverAssetId);
    setSelectedMedia(initialSelection);
    setCoverMediaId(getExploreCoverMediaId(initialSelection, coverAsset?.mediaId));
  }, [open, data]);

  const handleToggleMedia = (media: PreviewMedia) => {
    setSelectedMedia((current) => {
      const nextSelection = toggleExploreMediaSelection(current, {
        mediaId: media.mediaId,
        title: media.title,
      });
      setCoverMediaId((currentCover) => getExploreCoverMediaId(nextSelection, currentCover));
      return nextSelection;
    });
  };

  const handleMove = (mediaId: string, offset: -1 | 1) => {
    setSelectedMedia((current) => moveExploreSelectedMedia(current, mediaId, offset));
  };

  const handleSave = async () => {
    if (!work || selectedMedia.length === 0) {
      return;
    }

    try {
      await updateAssets.mutateAsync({
        workId: work.id,
        selectedMedia,
        coverMediaId: getExploreCoverMediaId(selectedMedia, coverMediaId),
      });
      toast.success(t("profile.media.toast.saved"));
      onOpenChange(false);
    } catch {
      toast.error(t("profile.media.toast.failed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-hidden">
        <DialogHeader>
          <DialogTitle>{t("profile.media.title")}</DialogTitle>
          <DialogDescription>{t("profile.media.description")}</DialogDescription>
        </DialogHeader>

        {isPending ? (
          <div className="flex min-h-56 items-center justify-center text-sm text-muted-foreground">
            <BerryonLoader size="region" label={t("profile.media.loading")} />
          </div>
        ) : null}

        {isError || (!isPending && !data) ? (
          <div className="rounded-lg border border-border bg-card/70 p-4 text-sm text-muted-foreground">
            {t("profile.media.loadFailed")}
          </div>
        ) : null}

        {data ? (
          <div className="grid min-h-0 gap-4 overflow-hidden lg:grid-cols-[minmax(0,1fr)_280px]">
            <section className="min-h-0 overflow-hidden rounded-lg border border-border bg-card/60">
              <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2">
                <h3 className="text-sm font-medium text-foreground">
                  {t("profile.media.projectMedia")}
                </h3>
                <span className="text-xs text-muted-foreground">
                  {t("profile.media.selectedCount", { count: selectedMedia.length })}
                </span>
              </div>
              <div className="grid max-h-[56vh] grid-cols-2 gap-2 overflow-y-auto p-3 sm:grid-cols-3 xl:grid-cols-4">
                {data.media.map((media) => {
                  const isSelected = isExploreMediaSelected(selectedMedia, media.id);
                  const isCover = coverMediaId === media.id;
                  return (
                    <button
                      key={media.id}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={t("profile.media.actions.toggleMedia", {
                        title: getMediaTitle(media) ?? t("profile.media.untitledMedia"),
                      })}
                      onClick={() =>
                        handleToggleMedia({
                          mediaId: media.id,
                          mediaType: media.mediaType,
                          url: media.url,
                          title: getMediaTitle(media),
                        })
                      }
                      className={cn(
                        "group overflow-hidden rounded-lg border bg-background text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected ? "border-primary" : "border-border hover:border-border/90",
                      )}
                    >
                      <div className="relative aspect-square bg-muted/30">
                        <MediaThumbnail
                          src={media.url}
                          mediaType={media.mediaType}
                          imagePreset="thumb"
                          videoPreset="thumb"
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                        {isSelected ? (
                          <span className="absolute left-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                            <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        ) : null}
                        {isCover ? (
                          <span className="absolute bottom-2 left-2 rounded-full border border-border bg-background/90 px-2 py-1 text-[10px] font-medium text-foreground backdrop-blur-sm">
                            {t("profile.media.cover")}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <aside className="min-h-0 rounded-lg border border-border bg-card/60">
              <div className="border-b border-border px-3 py-2">
                <h3 className="text-sm font-medium text-foreground">
                  {t("profile.media.selectedMedia")}
                </h3>
              </div>
              <div className="max-h-[56vh] space-y-2 overflow-y-auto p-3">
                {selectedMedia.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-3 py-8 text-center text-sm text-muted-foreground">
                    {t("profile.media.emptySelected")}
                  </p>
                ) : null}
                {selectedMedia.map((item, index) => {
                  const media = previewMediaById.get(item.mediaId);
                  if (!media) {
                    return null;
                  }
                  const isCover = coverMediaId === item.mediaId;
                  return (
                    <div
                      key={item.mediaId}
                      className="flex gap-2 rounded-lg border border-border bg-background p-2"
                    >
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md bg-muted/30">
                        <MediaThumbnail
                          src={media.url}
                          mediaType={media.mediaType}
                          imagePreset="thumb"
                          videoPreset="thumb"
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-1 text-xs font-medium text-foreground">
                          {media.title ?? t("profile.media.untitledMedia")}
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {t("profile.media.position", { index: index + 1 })}
                        </p>
                        {isCover ? (
                          <p className="mt-1 text-[11px] font-medium text-foreground">
                            {t("profile.media.cover")}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={index === 0}
                          aria-label={t("profile.media.actions.moveUp")}
                          onClick={() => handleMove(item.mediaId, -1)}
                        >
                          <ArrowUpIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={index === selectedMedia.length - 1}
                          aria-label={t("profile.media.actions.moveDown")}
                          onClick={() => handleMove(item.mediaId, 1)}
                        >
                          <ArrowDownIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant={isCover ? "secondary" : "ghost"}
                          size="icon"
                          className="h-7 w-7"
                          aria-label={t("profile.media.actions.setCover")}
                          onClick={() => setCoverMediaId(item.mediaId)}
                        >
                          <StarIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t("profile.media.actions.cancel")}
          </Button>
          <Button
            type="button"
            disabled={selectedMedia.length === 0 || updateAssets.isPending}
            onClick={handleSave}
          >
            {updateAssets.isPending ? (
              <BerryonLoader size="inline" />
            ) : (
              <CheckIcon aria-hidden="true" className="size-4" />
            )}
            {t("profile.media.actions.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
