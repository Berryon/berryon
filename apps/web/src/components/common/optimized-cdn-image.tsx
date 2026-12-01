import { forwardRef } from "react";
import {
  buildCdnImageUrl,
  CDN_IMAGE_TRANSFORM_PRESETS,
  type CdnImageTransformPresetName,
} from "@/lib/cdn-transform";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { CdnImage, type CdnImageProps } from "./cdn-image";

type OptimizedCdnImageProps = CdnImageProps & {
  preset: CdnImageTransformPresetName;
  largerPreset?: CdnImageTransformPresetName;
  transformsEnabled?: boolean;
};

export const OptimizedCdnImage = forwardRef<HTMLImageElement, OptimizedCdnImageProps>(
  function OptimizedCdnImage(props, ref) {
    const { src, preset, largerPreset, transformsEnabled: enabled, srcSet, ...rest } = props;
    if (typeof src !== "string") return <CdnImage ref={ref} src={src} srcSet={srcSet} {...rest} />;

    const original = marketingAssetUrl(src);
    const transformed = buildCdnImageUrl(original, { preset, enabled });
    let candidates = srcSet;
    if (!candidates && largerPreset && transformed !== original) {
      const larger = buildCdnImageUrl(original, { preset: largerPreset, enabled });
      candidates = `${transformed} ${CDN_IMAGE_TRANSFORM_PRESETS[preset].width}w, ${larger} ${CDN_IMAGE_TRANSFORM_PRESETS[largerPreset].width}w`;
    }

    return <CdnImage ref={ref} src={transformed} srcSet={candidates} {...rest} />;
  },
);
