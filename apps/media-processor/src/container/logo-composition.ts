import type { LogoPlacement } from "@repo/shared/exact-logo";
import sharp from "sharp";

type Size = { width: number; height: number };

export function logoBounds(base: Size, logo: Size, placement: LogoPlacement) {
  const margin = Math.round(Math.min(base.width, base.height) * placement.marginFraction);
  const scale = Math.min(
    (base.width * placement.widthFraction) / logo.width,
    Math.max(1, base.width - 2 * margin) / logo.width,
    Math.max(1, base.height - 2 * margin) / logo.height,
  );
  const width = Math.max(1, Math.round(logo.width * scale));
  const height = Math.max(1, Math.round(logo.height * scale));
  const center = placement.anchor === "center";
  let left = margin;
  let top = margin;
  if (center) {
    left = Math.floor((base.width - width) / 2);
    top = Math.floor((base.height - height) / 2);
  } else {
    if (placement.anchor.endsWith("right")) left = base.width - width - margin;
    if (placement.anchor.startsWith("bottom")) top = base.height - height - margin;
  }
  return { width, height, left, top };
}

export async function compositeLogo(base: Buffer, logo: Buffer, placement: LogoPlacement) {
  const options = { limitInputPixels: 64_000_000, failOn: "warning" as const };
  const artwork = sharp(base, options).autoOrient();
  const mark = sharp(logo, options).autoOrient();
  const [baseInfo, logoInfo] = await Promise.all([artwork.metadata(), mark.metadata()]);
  const { width, height, left, top } = logoBounds(
    baseInfo.autoOrient,
    logoInfo.autoOrient,
    placement,
  );
  const input = await mark.resize(width, height, { fit: "fill" }).png().toBuffer();
  const result = await artwork
    .composite([{ input, left, top }])
    .png()
    .toBuffer({ resolveWithObject: true });
  return { ...result, mimeType: "image/png" as const };
}
