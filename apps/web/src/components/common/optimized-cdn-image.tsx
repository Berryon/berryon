import { forwardRef } from "react";
import {
  buildCdnImageUrl,
  buildCdnVideoPosterUrl,
  type CdnImageTransformPresetName,
  type CdnVideoPosterPresetName,
  isSupportedVideoUrl,
} from "@/lib/cdn-transform";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { CdnImage, type CdnImageProps } from "./cdn-image";

type OptimizedCdnImageProps = CdnImageProps & {
  preset: CdnImageTransformPresetName;
  transformsEnabled?: boolean;
};

type VideoPosterImageProps = CdnImageProps & {
  preset: CdnVideoPosterPresetName;
  transformsEnabled?: boolean;
};

type CdnMediaPreviewProps = CdnImageProps & {
  mediaType?: "image" | "video" | string | null;
  imagePreset: CdnImageTransformPresetName;
  videoPreset: CdnVideoPosterPresetName;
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

export const VideoPosterImage = forwardRef<HTMLImageElement, VideoPosterImageProps>(
  function VideoPosterImage(props, ref) {
    const { src, preset, transformsEnabled, ...rest } = props;
    const transformedSrc =
      typeof src === "string"
        ? buildCdnVideoPosterUrl(src, { preset, enabled: transformsEnabled })
        : src;

    return <CdnImage ref={ref} src={transformedSrc} {...rest} />;
  },
);

export const CdnMediaPreview = forwardRef<HTMLImageElement, CdnMediaPreviewProps>(
  function CdnMediaPreview(props, ref) {
    const { src, mediaType, imagePreset, videoPreset, transformsEnabled, ...rest } = props;
    const isVideo = mediaType === "video" || (typeof src === "string" && isSupportedVideoUrl(src));
    let transformedSrc = src;

    if (typeof src === "string" && isVideo) {
      transformedSrc = buildCdnVideoPosterUrl(src, {
        preset: videoPreset,
        enabled: transformsEnabled,
      });
    }

    if (typeof src === "string" && !isVideo) {
      transformedSrc = buildCdnImageUrl(src, {
        preset: imagePreset,
        enabled: transformsEnabled,
      });
    }

    return <CdnImage ref={ref} src={transformedSrc} {...rest} />;
  },
);
