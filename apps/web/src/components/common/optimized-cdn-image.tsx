import { forwardRef } from "react";
import { buildCdnImageUrl, type CdnImageTransformPresetName } from "@/lib/cdn-transform";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { CdnImage, type CdnImageProps } from "./cdn-image";

type OptimizedCdnImageProps = CdnImageProps & {
  preset: CdnImageTransformPresetName;
  transformsEnabled?: boolean;
};

export const OptimizedCdnImage = forwardRef<HTMLImageElement, OptimizedCdnImageProps>(
  function OptimizedCdnImage(props, ref) {
    const { src, preset, transformsEnabled, ...rest } = props;
    const transformedSrc =
      typeof src === "string"
        ? buildCdnImageUrl(marketingAssetUrl(src), { preset, enabled: transformsEnabled })
        : src;

    return <CdnImage ref={ref} src={transformedSrc} {...rest} />;
  },
);
