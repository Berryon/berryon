import { CdnImage } from "@/components/common/cdn-image";
import { cn } from "@/lib/utils";
import { useAssetStore } from "@/stores/use-asset-store";
import { FilmStrip, TextAa } from "@phosphor-icons/react";

interface AssetCardProps {
  asset: {
    id: string;
    type: string;
    title: string;
    r2Url?: string | null;
    content?: string | null;
    width?: number | null;
    height?: number | null;
  };
}

export function AssetCard({ asset }: AssetCardProps) {
  // Subscribe to ONLY this card's selection state — prevents all-cards re-render
  const isSelected = useAssetStore((s) => s.selectedAssetIds.has(asset.id));
  const toggleAssetSelection = useAssetStore((s) => s.toggleAssetSelection);
  const setAssetSelection = useAssetStore((s) => s.setAssetSelection);

  const handleClick = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey) {
      toggleAssetSelection(asset.id);
    } else {
      setAssetSelection(asset.id);
    }
  };

  return (
    <button
      type="button"
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-lg border bg-card text-left transition-colors",
        isSelected ? "border-primary ring-2 ring-primary" : "border-border hover:border-primary/50",
      )}
      onClick={handleClick}
    >
      {/* Preview area */}
      <div className="relative aspect-square w-full overflow-hidden bg-muted/30">
        {asset.type === "prompt" ? (
          <div className="flex h-full flex-col gap-1.5 p-3">
            <TextAa className="h-4 w-4 text-muted-foreground" />
            <p className="line-clamp-4 text-xs text-muted-foreground">{asset.content}</p>
          </div>
        ) : asset.type === "video" ? (
          asset.r2Url ? (
            <video
              src={asset.r2Url}
              className="h-full w-full object-cover"
              muted
              preload="metadata"
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <FilmStrip className="h-8 w-8 text-muted-foreground" />
            </div>
          )
        ) : asset.r2Url ? (
          <CdnImage src={asset.r2Url} alt={asset.title} className="h-full w-full object-cover" />
        ) : null}

        {asset.type === "video" ? (
          <div className="absolute bottom-1.5 right-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
            Video
          </div>
        ) : null}
      </div>

      {/* Title */}
      <div className="border-t border-border/50 px-2.5 py-2">
        <p className="truncate text-xs font-medium text-foreground">{asset.title}</p>
      </div>
    </button>
  );
}
