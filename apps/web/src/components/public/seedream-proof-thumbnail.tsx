import { CdnImage } from "@/components/common/cdn-image";
import { buildCdnImageUrl, CDN_IMAGE_TRANSFORM_PRESETS } from "@/lib/cdn-transform";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";

export function SeedreamProofThumbnail({
  alt,
  asset,
  first,
}: {
  alt: string;
  asset: { src: string; width: number; height: number };
  first: boolean;
}) {
  const original = marketingAssetUrl(asset.src);
  const candidates = (["previewThumb", "previewCard"] as const).map(
    (preset) =>
      `${buildCdnImageUrl(original, { preset })} ${CDN_IMAGE_TRANSFORM_PRESETS[preset].width}w`,
  );
  candidates.push(`${original} ${asset.width}w`);

  return (
    <CdnImage
      alt={alt}
      className="aspect-[3/4] w-full rounded-xl object-cover"
      fetchPriority={first ? "high" : "low"}
      height={asset.height}
      sizes="(min-width: 72rem) 16rem, (min-width: 64rem) calc(25vw - 2rem), (min-width: 48rem) calc(50vw - 1.875rem), calc(50vw - 1.375rem)"
      src={original}
      srcSet={candidates.join(", ")}
      width={asset.width}
    />
  );
}
