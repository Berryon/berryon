import { type SocialPreset, socialPresets } from "../data/social-image-presets";
import {
  getImageBaseName,
  type LoadedImageFile,
  loadImageFile,
  renderImageBlob,
} from "./image-tools";

export type SocialFit = "contain" | "cover";
export interface SocialInput extends LoadedImageFile {
  id: string;
  name: string;
}
export interface SocialOutput {
  id: string;
  preset: SocialPreset;
  fileName: string;
  blob: Blob;
  url: string;
  enlarged: boolean;
}
export const MAX_SOCIAL_IMAGES = 20;
export const MAX_SOCIAL_OUTPUTS = 120;

export async function loadSocialImages(files: File[]): Promise<SocialInput[]> {
  if (
    !files.length ||
    files.length > MAX_SOCIAL_IMAGES ||
    files.reduce((n, f) => n + f.size, 0) > 100 * 1024 * 1024
  )
    throw new Error("limits");
  if (
    files.some(
      (f) =>
        !["image/jpeg", "image/png", "image/webp"].includes(f.type) || f.size > 20 * 1024 * 1024,
    )
  )
    throw new Error("files");
  const inputs: SocialInput[] = [];
  try {
    for (const file of files) {
      const loaded = await loadImageFile(file);
      if (
        loaded.width * loaded.height > 40_000_000 ||
        inputs.reduce((n, i) => n + i.width * i.height, 0) + loaded.width * loaded.height >
          160_000_000
      ) {
        URL.revokeObjectURL(loaded.objectUrl);
        throw new Error("limits");
      }
      inputs.push({ ...loaded, id: crypto.randomUUID(), name: file.name });
    }
    return inputs;
  } catch (error) {
    for (const input of inputs) URL.revokeObjectURL(input.objectUrl);
    throw error;
  }
}

export function socialImageGeometry(
  sw: number,
  sh: number,
  width: number,
  height: number,
  fit: SocialFit,
) {
  if (![sw, sh, width, height].every((n) => Number.isFinite(n) && n > 0))
    throw new Error("Invalid image dimensions");
  const scale =
    fit === "cover" ? Math.max(width / sw, height / sh) : Math.min(width / sw, height / sh);
  return {
    x: (width - sw * scale) / 2,
    y: (height - sh * scale) / 2,
    width: sw * scale,
    height: sh * scale,
    enlarged: scale > 1,
  };
}

export function socialFileName(name: string, index: number, preset: SocialPreset) {
  const base =
    getImageBaseName(name)
      .replace(/[\\/:*?"<>|\p{Cc}]/gu, "-")
      .replace(/^\.+/, "")
      .slice(0, 80) || "image";
  return `${String(index + 1).padStart(2, "0")}-${base}-${preset.width}x${preset.height}.jpg`;
}

export async function renderSocialPack(
  inputs: SocialInput[],
  presetIds: string[],
  fit: SocialFit,
  background: string,
  onProgress: (n: number) => void,
  signal: AbortSignal,
): Promise<SocialOutput[]> {
  const presets = socialPresets.filter((p) => presetIds.includes(p.id));
  if (
    !inputs.length ||
    !presets.length ||
    inputs.length > MAX_SOCIAL_IMAGES ||
    inputs.length * presets.length > MAX_SOCIAL_OUTPUTS
  )
    throw new Error("limits");
  const outputs: SocialOutput[] = [];
  let bytes = 0;
  try {
    for (const preset of presets) {
      for (const [index, input] of inputs.entries()) {
        signal.throwIfAborted();
        const geometry = socialImageGeometry(
          input.width,
          input.height,
          preset.width,
          preset.height,
          fit,
        );
        const blob = await renderImageBlob({
          image: input.image,
          sourceWidth: input.width,
          sourceHeight: input.height,
          outputWidth: preset.width,
          outputHeight: preset.height,
          mimeType: "image/jpeg",
          quality: 0.92,
          background,
          destination: geometry,
        });
        signal.throwIfAborted();
        bytes += blob.size;
        if (bytes > 200 * 1024 * 1024) throw new Error("limits");
        outputs.push({
          id: `${input.id}-${preset.id}`,
          preset,
          fileName: socialFileName(input.name, index, preset),
          blob,
          url: URL.createObjectURL(blob),
          enlarged: geometry.enlarged,
        });
        onProgress(outputs.length);
      }
    }
    return outputs;
  } catch (error) {
    for (const output of outputs) URL.revokeObjectURL(output.url);
    throw error;
  }
}

export async function socialPackZip(outputs: SocialOutput[]) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const output of outputs)
    zip.file(`${output.preset.platform}/${output.preset.id}/${output.fileName}`, output.blob);
  return zip.generateAsync({ type: "blob" });
}
