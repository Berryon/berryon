import { CheckIcon, ImageSquareIcon, MagnifyingGlassIcon, PlusIcon } from "@phosphor-icons/react";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AssetGridSkeleton } from "@/components/assets/asset-grid-skeleton";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAssetSearch, useMoodboardAssetPages } from "@/hooks/use-assets";
import { queryContentState } from "@/lib/query-content-state";
import { cn } from "@/lib/utils";

type TranslationFn = (key: string, options?: Record<string, unknown>) => string;

// Matches addMoodboardItemsSchema's per-request limit.
const MAX_SELECTION = 50;

export function AddFromUrlDialog({
  open,
  onClose,
  onSubmit,
  pending,
  t,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (url: string) => Promise<void>;
  pending: boolean;
  t: TranslationFn;
}) {
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (open) setUrl("");
  }, [open]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextUrl = url.trim();
    if (!nextUrl || pending) return;

    try {
      await onSubmit(nextUrl);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("moodboards.detail.linkFailed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (!nextOpen ? onClose() : null)}>
      <DialogContent className="max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{t("moodboards.detail.linkDialogTitle")}</DialogTitle>
            <DialogDescription>{t("moodboards.detail.linkDialogDesc")}</DialogDescription>
          </DialogHeader>

          <div className="mt-5 space-y-2">
            <Label htmlFor="moodboard-link-url" className="text-xs text-muted-foreground">
              {t("moodboards.detail.linkUrlLabel")}
            </Label>
            <Input
              id="moodboard-link-url"
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder={t("moodboards.detail.linkUrlPlaceholder")}
              autoFocus
            />
          </div>

          <DialogFooter className="mt-6">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t("moodboards.detail.cancel")}
            </Button>
            <Button type="submit" disabled={!url.trim() || pending}>
              {pending
                ? t("moodboards.detail.linkDialogAdding")
                : t("moodboards.detail.linkDialogAdd")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AssetPickerDialog({
  open,
  onClose,
  existingAssetIds,
  onSubmit,
  pending,
  t,
}: {
  open: boolean;
  onClose: () => void;
  existingAssetIds: ReadonlySet<string>;
  onSubmit: (assetIds: string[]) => Promise<void>;
  pending: boolean;
  t: TranslationFn;
}) {
  const { search, setSearch, query: searchQuery, waiting } = useAssetSearch(open);
  const query = useMoodboardAssetPages(searchQuery, open && !waiting);
  const state = waiting ? "loading" : queryContentState(query.data, query.isError);
  const [selectedAssetIds, setSelectedAssetIds] = useState<Set<string>>(() => new Set());
  const atLimit = selectedAssetIds.size >= MAX_SELECTION;

  useEffect(() => {
    if (!open) return;
    setSelectedAssetIds(new Set());
  }, [open]);

  const filteredAssets =
    query.data?.pages.flatMap((page) =>
      page.items.filter((asset) => asset.type === "image" && !existingAssetIds.has(asset.id)),
    ) ?? [];

  const toggleAsset = (assetId: string) => {
    setSelectedAssetIds((current) => {
      const next = new Set(current);
      if (next.has(assetId)) {
        next.delete(assetId);
      } else {
        next.add(assetId);
      }
      return next;
    });
  };

  const handleSubmit = async () => {
    if (selectedAssetIds.size === 0 || pending) return;
    try {
      await onSubmit([...selectedAssetIds]);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("moodboards.detail.assetAddFailed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (!nextOpen ? onClose() : null)}>
      <DialogContent className="flex max-h-[82vh] max-w-4xl flex-col overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-5 py-4">
          <DialogTitle>{t("moodboards.detail.assetDialogTitle")}</DialogTitle>
          <DialogDescription>{t("moodboards.detail.assetDialogDesc")}</DialogDescription>
        </DialogHeader>

        <div className="border-b border-border/70 px-5 py-3">
          <div className="relative">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-10 rounded-full bg-background pl-9"
              maxLength={255}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("moodboards.detail.assetDialogSearch")}
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {state === "loading" && <AssetGridSkeleton compact />}
          {state === "error" && (
            <div className="space-y-3 py-8 text-center" role="alert">
              <p>{t("common:errors.unexpected")}</p>
              <Button variant="outline" onClick={() => void query.refetch()}>
                {t("common:actions.retry")}
              </Button>
            </div>
          )}
          {state === "ready" && filteredAssets.length > 0 && (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-3">
              {filteredAssets.map((asset) => {
                const selected = selectedAssetIds.has(asset.id);
                return (
                  <button
                    key={asset.id}
                    type="button"
                    aria-pressed={selected}
                    disabled={pending || (atLimit && !selected)}
                    className={cn(
                      "group overflow-hidden rounded-lg border bg-card text-left transition-colors",
                      selected ? "border-primary" : "border-border hover:border-primary/60",
                    )}
                    onClick={() => toggleAsset(asset.id)}
                  >
                    <div className="relative aspect-square bg-muted">
                      {asset.r2Url ? (
                        <CdnImage
                          src={asset.thumbnailR2Url ?? asset.r2Url}
                          alt={asset.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <ImageSquareIcon className="h-7 w-7 text-muted-foreground" />
                        </div>
                      )}
                      {selected ? (
                        <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <CheckIcon className="h-3.5 w-3.5" weight="bold" />
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-1.5 text-xs text-muted-foreground">
                      <PlusIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{asset.title}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {state === "ready" && query.hasNextPage && (
            <div className="mt-4 flex flex-col items-center gap-2">
              {query.isFetchNextPageError && <p role="alert">{t("common:errors.unexpected")}</p>}
              <Button
                type="button"
                variant="outline"
                disabled={query.isFetching}
                onClick={() => void query.fetchNextPage()}
              >
                {query.isFetchingNextPage
                  ? t("common:status.loading")
                  : query.isFetchNextPageError
                    ? t("common:actions.retry")
                    : t("moodboards.detail.assetDialogLoadMore")}
              </Button>
            </div>
          )}
          {state === "ready" && !query.hasNextPage && filteredAssets.length === 0 && (
            <div className="flex min-h-52 items-center justify-center rounded-lg border border-dashed border-border text-center text-sm text-muted-foreground">
              {searchQuery
                ? t("moodboards.detail.assetDialogNoMatches")
                : t("moodboards.detail.noAvailableAssets")}
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-border px-5 py-3">
          {atLimit && (
            <p role="status" className="mr-auto self-center text-sm text-muted-foreground">
              {t("moodboards.detail.assetDialogLimit", { limit: MAX_SELECTION })}
            </p>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("moodboards.detail.cancel")}
          </Button>
          <Button
            type="button"
            disabled={selectedAssetIds.size === 0 || pending}
            onClick={handleSubmit}
          >
            {t("moodboards.detail.assetDialogAddCount", { count: selectedAssetIds.size })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
