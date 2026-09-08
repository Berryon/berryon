import { forwardRef, type ImgHTMLAttributes } from "react";
import { marketingAssetSrcSet, marketingAssetUrl } from "../../../marketing/lib/marketing-assets";

export type CdnImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "crossOrigin">;

// Use for any img whose src may point at our R2 CDN.
// CORS mode keeps the browser from polluting the CF cache with no-ACAO responses
// and keeps the image usable inside canvas (no tainting on drawImage/getImageData).
export const CdnImage = forwardRef<HTMLImageElement, CdnImageProps>(function CdnImage(props, ref) {
  const { alt = "", src, srcSet, ...rest } = props;

  return (
    <img
      ref={ref}
      alt={alt}
      crossOrigin="anonymous"
      referrerPolicy="strict-origin-when-cross-origin"
      {...rest}
      src={src === undefined ? undefined : marketingAssetUrl(src)}
      srcSet={srcSet === undefined ? undefined : marketingAssetSrcSet(srcSet)}
    />
  );
});
