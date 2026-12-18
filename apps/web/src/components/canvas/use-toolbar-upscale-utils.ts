import {
  estimateNanoBanana3UpscaleDimensions,
  NANO_BANANA_3_MODEL_ID,
  NANO_BANANA_3_UPSCALE_8K_MIN_PIXELS,
  NANO_BANANA_3_UPSCALE_RESOLUTIONS,
  type NanoBanana3UpscaleResolution,
  quoteNanoBanana3UpscaleMicroUsd,
  quoteUpscaleMicroUsd,
  type UpscaleImage,
} from "@repo/shared";
import type { DropdownOption } from "./toolbar-dropdown-button";

export type UpscaleChoice = "nb3-2K" | "nb3-4K" | "nb3-8K" | "seedvr-x2" | "seedvr-x4";

type UpscaleOption = DropdownOption<UpscaleChoice> & { approvedMicroUsd?: number };

export interface UpscaleDropdownSection {
  id: "nb3" | "seedvr";
  label: string;
  options: UpscaleOption[];
}

export type UpscaleLocaleKey =
  | "floatingToolbar.upscaleNb3Tier"
  | "floatingToolbar.upscaleDescription"
  | "floatingToolbar.upscaleNb38kMinPixels"
  | "floatingToolbar.upscaleAlreadyAtResolution"
  | "floatingToolbar.upscale2x"
  | "floatingToolbar.upscale4x"
  | "floatingToolbar.upscaleDisabledReason"
  | "floatingToolbar.upscaleSectionNb3"
  | "floatingToolbar.upscaleSectionSeedvr";

const SEEDVR_MAX_OUTPUT_MEGAPIXELS = 17;

export function buildUpscaleOptionSections(input: {
  dims: { width: number; height: number } | null;
  costLabel?: (microUsd: number) => string;
  t: (key: UpscaleLocaleKey, options?: Record<string, unknown>) => string;
}): UpscaleDropdownSection[] {
  const { dims, costLabel, t } = input;
  const inputPixels = dims ? dims.width * dims.height : null;

  const nb3Options: UpscaleOption[] = NANO_BANANA_3_UPSCALE_RESOLUTIONS.map(
    (tier: NanoBanana3UpscaleResolution) => {
      const value = `nb3-${tier}` as UpscaleChoice;
      const label = t("floatingToolbar.upscaleNb3Tier", { tier });
      const approvedMicroUsd = costLabel
        ? quoteNanoBanana3UpscaleMicroUsd({ targetResolution: tier }).microUsd
        : undefined;
      const sublabel = approvedMicroUsd === undefined ? undefined : costLabel?.(approvedMicroUsd);
      const disabledFor8k =
        tier === "8K" && inputPixels !== null && inputPixels <= NANO_BANANA_3_UPSCALE_8K_MIN_PIXELS;

      if (!dims) {
        return {
          value,
          label,
          approvedMicroUsd,
          sublabel,
        };
      }

      const out = estimateNanoBanana3UpscaleDimensions(dims.width, dims.height, tier);
      const alreadyAtResolution = out.width * out.height <= dims.width * dims.height;
      const disabled = disabledFor8k || alreadyAtResolution;
      const disabledReason = disabledFor8k
        ? t("floatingToolbar.upscaleNb38kMinPixels")
        : alreadyAtResolution
          ? t("floatingToolbar.upscaleAlreadyAtResolution")
          : undefined;

      return {
        value,
        label,
        approvedMicroUsd,
        sublabel,
        description: t("floatingToolbar.upscaleDescription", {
          width: Math.round(dims.width),
          height: Math.round(dims.height),
          outWidth: out.width,
          outHeight: out.height,
        }),
        disabled,
        disabledReason,
      };
    },
  );

  const seedvrFactors: Array<{
    value: "seedvr-x2" | "seedvr-x4";
    factor: "x2" | "x4";
    multiplier: number;
    label: string;
  }> = [
    { value: "seedvr-x2", factor: "x2", multiplier: 2, label: t("floatingToolbar.upscale2x") },
    { value: "seedvr-x4", factor: "x4", multiplier: 4, label: t("floatingToolbar.upscale4x") },
  ];

  const seedvrOptions: UpscaleOption[] = seedvrFactors.map(
    ({ value, factor, multiplier, label }) => {
      if (!dims) {
        return { value, label, disabled: Boolean(costLabel) };
      }
      const outW = Math.round(dims.width * multiplier);
      const outH = Math.round(dims.height * multiplier);
      const outMP = (outW * outH) / 1_000_000;
      const exceedsLimit = outMP > SEEDVR_MAX_OUTPUT_MEGAPIXELS;
      const approvedMicroUsd = costLabel
        ? quoteUpscaleMicroUsd({
            inputWidth: dims.width,
            inputHeight: dims.height,
            factor,
          }).microUsd
        : undefined;
      const sublabel = approvedMicroUsd === undefined ? undefined : costLabel?.(approvedMicroUsd);

      return {
        value,
        label,
        approvedMicroUsd,
        sublabel,
        description: t("floatingToolbar.upscaleDescription", {
          width: Math.round(dims.width),
          height: Math.round(dims.height),
          outWidth: outW,
          outHeight: outH,
        }),
        disabled: exceedsLimit,
        disabledReason: exceedsLimit
          ? t("floatingToolbar.upscaleDisabledReason", {
              megapixels: outMP.toFixed(1),
              limit: SEEDVR_MAX_OUTPUT_MEGAPIXELS,
            })
          : undefined,
      };
    },
  );

  return [
    {
      id: "nb3",
      label: t("floatingToolbar.upscaleSectionNb3"),
      options: nb3Options,
    },
    {
      id: "seedvr",
      label: t("floatingToolbar.upscaleSectionSeedvr"),
      options: seedvrOptions,
    },
  ];
}

export function buildUpscaleSubmissionSpec(
  choice: UpscaleChoice,
  input: { projectId: string; imageData: string },
): {
  request: UpscaleImage;
  placeholder: {
    modelId: string;
    modelName: string;
    prompt: string;
    imageSize: string;
  };
} {
  if (choice.startsWith("nb3-")) {
    const targetResolution = choice.slice(4) as NanoBanana3UpscaleResolution;
    return {
      request: {
        projectId: input.projectId,
        imageData: input.imageData,
        upscaleFactor: "x2",
        engine: "nano-banana-3",
        targetResolution,
      },
      placeholder: {
        modelId: NANO_BANANA_3_MODEL_ID,
        modelName: `Quality HD · ${targetResolution}`,
        prompt: `Upscale ${targetResolution}`,
        imageSize: targetResolution,
      },
    };
  }

  const upscaleFactor = choice === "seedvr-x4" ? "x4" : "x2";
  return {
    request: {
      projectId: input.projectId,
      imageData: input.imageData,
      engine: "seedvr",
      upscaleFactor,
    },
    placeholder: {
      modelId: "fal-ai/seedvr/upscale/image",
      modelName: `Fast HD · ${upscaleFactor === "x4" ? "4×" : "2×"}`,
      prompt: `Upscale ${upscaleFactor}`,
      imageSize: "1K",
    },
  };
}
