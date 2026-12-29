import { StarIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ui/shimmer";
import { NodeFlowLibraryItem } from "./library-item";
import type { NodeFlowLibraryAsset } from "./library-types";
import type { LibraryAssetActions } from "./use-library-asset-actions";
import { type LibraryFavoriteActions, useLibraryAssets } from "./use-library-assets";

export function LibraryError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation("nodeFlow");
  return (
    <div className="col-span-full flex flex-wrap items-center justify-center gap-2 px-2 py-5 text-center text-xs text-muted-foreground">
      <span role="alert">{t("library.loadFailed")}</span>
      <Button type="button" variant="ghost" size="sm" onClick={onRetry}>
        {t("library.retry")}
      </Button>
    </div>
  );
}

export function LibraryItems({
  ownerId,
  scopeKey,
  folderId,
  search = "",
  favoriteOnly = false,
  disabled,
  pendingId,
  favorites,
  onInsert,
  actions,
  pathFor,
}: {
  ownerId: string;
  scopeKey: string;
  folderId: string | null | undefined;
  search?: string;
  favoriteOnly?: boolean;
  disabled: boolean;
  pendingId: string | null;
  favorites: LibraryFavoriteActions;
  onInsert: (asset: NodeFlowLibraryAsset, point?: { x: number; y: number }) => void;
  actions: LibraryAssetActions;
  pathFor?: (asset: NodeFlowLibraryAsset) => string;
}) {
  const { t } = useTranslation("nodeFlow");
  const assets = useLibraryAssets({ ownerId, scopeKey, folderId, search, favoriteOnly });
  return (
    <div
      className="grid grid-cols-3 gap-1.5 p-0.5"
      aria-busy={assets.waiting || assets.isFetchingNextPage}
    >
      {assets.waiting && (
        <p
          className="col-span-full flex flex-wrap items-center justify-center gap-2 px-2 py-5 text-center text-xs text-muted-foreground"
          role="status"
        >
          <Shimmer>{t("library.loading")}</Shimmer>
        </p>
      )}
      {assets.items.map((asset) => (
        <div key={asset.id} className="group relative min-w-0">
          <LibraryFavoriteButton
            asset={asset}
            disabled={disabled}
            pending={favorites.pendingIds.includes(asset.id)}
            onToggle={(target) => void favorites.toggle(target)}
          />
          <NodeFlowLibraryItem
            asset={asset}
            path={pathFor?.(asset)}
            disabled={disabled}
            inserting={pendingId === asset.id}
            onInsert={onInsert}
            actions={actions}
          />
        </div>
      ))}
      {assets.isError && <LibraryError onRetry={() => void assets.refetch()} />}
      {!assets.waiting && !assets.isError && !assets.hasNextPage && assets.items.length === 0 && (
        <p
          className="col-span-full flex flex-wrap items-center justify-center gap-2 px-2 py-5 text-center text-xs text-muted-foreground"
          role="status"
        >
          {t(
            folderId === undefined && !search && !favoriteOnly
              ? "library.uploadsEmpty"
              : libraryEmptyKey(search, favoriteOnly),
          )}
        </p>
      )}
      {assets.hasNextPage && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="col-span-full text-xs"
          disabled={assets.isFetchingNextPage}
          onClick={() => void assets.fetchNextPage()}
        >
          {t(assets.isFetchingNextPage ? "library.loading" : "library.loadMore")}
        </Button>
      )}
    </div>
  );
}

function libraryEmptyKey(search: string, favoriteOnly: boolean) {
  if (search) return "library.noResults";
  return favoriteOnly ? "library.favoritesEmpty" : "library.empty";
}

function LibraryFavoriteButton({
  asset,
  disabled,
  pending,
  onToggle,
}: {
  asset: NodeFlowLibraryAsset;
  disabled: boolean;
  pending: boolean;
  onToggle: (asset: NodeFlowLibraryAsset) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const label = t(asset.isFavorite ? "library.favoriteRemove" : "library.favoriteAdd");
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="absolute top-1 left-1 z-10 size-7 bg-popover/90 pointer-fine:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 data-[favorite]:opacity-100"
      data-favorite={asset.isFavorite || undefined}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      aria-label={`${label} ${asset.title}`}
      title={label}
      onClick={() => onToggle(asset)}
    >
      <StarIcon weight={asset.isFavorite ? "fill" : "regular"} />
    </Button>
  );
}
