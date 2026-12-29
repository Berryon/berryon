import { formatCostUsd } from "@repo/shared";
import { env } from "@/env";
import { isPaidFromBalance } from "@/lib/billing-mode";
import type { StudioTask } from "./studio-api";
import {
  resolveStudioModelDisplayName,
  STUDIO_QUALITY_LABELS,
  type StudioLocale,
  type StudioVideoModelSpec,
  usesFrameDrivenVideoAspectRatio,
} from "./studio-models";

export interface StudioDetailField {
  label: string;
  value: string;
  hint?: string;
}

export interface StudioDetailImage {
  url: string;
  label?: string;
}

export interface StudioDetailMediaGroup {
  label: string;
  images: StudioDetailImage[];
  clips: string[];
}

const LONG_IMAGE_LENGTHS = {
  short: { en: "Short", "zh-CN": "短" },
  medium: { en: "Medium", "zh-CN": "中" },
  long: { en: "Long", "zh-CN": "长" },
} as const;

export function formatUpscaleLabel(factor: 2 | 4 | null, locale: StudioLocale): string {
  const label = locale === "zh-CN" ? "高清放大" : "Upscale";
  return factor ? `${factor}× ${label}` : label;
}

export function formatStudioCharge(task: StudioTask, locale: StudioLocale): string | null {
  if (!isPaidFromBalance(task)) return null;
  const amountUnknown = !task.reservedMicroUsd && !task.chargedMicroUsd;
  if (env.VITE_SELF_HOST_MODE && amountUnknown) return null;
  const isZh = locale === "zh-CN";
  const reserved = formatCostUsd(task.reservedMicroUsd);
  if (task.reservationStatus === "consumed") {
    return formatCostUsd(task.chargedMicroUsd ?? task.reservedMicroUsd);
  }
  if (task.reservationStatus === "refunded") {
    return isZh ? `${reserved} 已退回` : `${reserved} refunded`;
  }
  if (task.reservationStatus === "reserved") {
    return isZh ? `${reserved} 预扣` : `${reserved} reserved`;
  }
  return null;
}

function soundLabel(
  generateAudio: boolean | null,
  model: StudioVideoModelSpec | undefined,
  isZh: boolean,
): string | null {
  const hasAudio = model?.alwaysHasAudio ? true : generateAudio;
  if (hasAudio === null) return null;
  if (hasAudio) return isZh ? "含原声" : "Native audio";
  return isZh ? "无声" : "Silent";
}

export function describeStudioFields({
  task,
  resultSize,
  videoModel,
  locale,
}: {
  task: StudioTask;
  resultSize?: { width: number; height: number } | null;
  videoModel?: StudioVideoModelSpec;
  locale: StudioLocale;
}): StudioDetailField[] {
  const isZh = locale === "zh-CN";
  const fields: StudioDetailField[] = [];
  const add = (label: string, value: string | null | undefined, hint?: string) => {
    if (value) fields.push(hint ? { label, value, hint } : { label, value });
  };
  const pixels = resultSize ? `${resultSize.width} × ${resultSize.height}` : undefined;
  const ratio = (value: string | null) =>
    value === "auto" ? (isZh ? "自动" : "Auto") : (value ?? null);
  const seconds = (value: number | null) =>
    value === null ? null : isZh ? `${value} 秒` : `${value}s`;
  const labels = isZh
    ? {
        model: "模型",
        ratio: "画面比例",
        size: "分辨率",
        pixels: "尺寸",
        quality: "画质",
        count: "张数",
        duration: "时长",
        resolution: "清晰度",
        sound: "声音",
        cost: "费用",
      }
    : {
        model: "Model",
        ratio: "Aspect ratio",
        size: "Resolution",
        pixels: "Size",
        quality: "Quality",
        count: "Images",
        duration: "Duration",
        resolution: "Resolution",
        sound: "Sound",
        cost: "Cost",
      };
  const generation = task.generation;

  if (generation?.kind === "image") {
    if (generation.longImage) {
      const { length, skill } = generation.longImage;
      add(
        isZh ? "类型" : "Type",
        skill === "webpage" ? (isZh ? "网页长图" : "Webpage") : isZh ? "电商长图" : "Product page",
      );
      if (length === "short" || length === "medium" || length === "long") {
        add(isZh ? "长度" : "Length", LONG_IMAGE_LENGTHS[length][locale]);
      }
    } else {
      add(labels.ratio, ratio(generation.aspectRatio));
    }
    if (generation.width && generation.height) add(labels.pixels, pixels);
    else
      add(labels.size, generation.imageSize ?? pixels, generation.imageSize ? pixels : undefined);
    if (
      generation.quality === "low" ||
      generation.quality === "medium" ||
      generation.quality === "high"
    ) {
      add(labels.quality, STUDIO_QUALITY_LABELS[generation.quality][locale]);
    }
    if (generation.background === "transparent") {
      add(isZh ? "背景" : "Background", isZh ? "透明" : "Transparent");
    }
    if (generation.midjourneyOptions) {
      const { raw, referenceStrength } = generation.midjourneyOptions;
      if (raw) add("Raw", isZh ? "开启" : "On");
      if (generation.referenceImages.length > 0 && referenceStrength !== undefined) {
        add(isZh ? "参考强度" : "Reference strength", String(referenceStrength));
      }
    }
    const count = generation.numberOfImages ?? 1;
    add(labels.count, isZh ? `${count} 张` : String(count));
  } else if (generation?.kind === "video" || generation?.kind === "template") {
    if (generation.kind === "template") {
      add(labels.model, resolveStudioModelDisplayName(task.providerModel));
    }
    const followsFrame =
      generation.kind === "video" &&
      videoModel !== undefined &&
      usesFrameDrivenVideoAspectRatio(videoModel, "frames", Boolean(generation.startImage));
    add(
      labels.ratio,
      followsFrame ? (isZh ? "跟随首帧" : "Matches start frame") : ratio(generation.aspectRatio),
    );
    add(labels.duration, seconds(generation.duration));
    add(labels.resolution, generation.resolution);
    add(labels.sound, soundLabel(generation.generateAudio, videoModel, isZh));
  } else {
    if (generation?.kind !== "upscale") {
      add(labels.model, resolveStudioModelDisplayName(task.providerModel));
    }
    add(labels.pixels, pixels);
  }
  add(labels.cost, formatStudioCharge(task, locale));
  return fields;
}

export function describeStudioMedia(
  task: StudioTask,
  locale: StudioLocale,
): StudioDetailMediaGroup[] {
  const isZh = locale === "zh-CN";
  const generation = task.generation;
  const groups: StudioDetailMediaGroup[] = [];
  if (generation?.kind === "upscale" && generation.sourceImage) {
    groups.push({
      label: isZh ? "原图" : "Original",
      images: [{ url: generation.sourceImage }],
      clips: [],
    });
  }
  if (generation?.kind === "image" && generation.referenceImages.length > 0) {
    groups.push({
      label: isZh ? "参考图" : "References",
      images: generation.referenceImages.map((url) => ({ url })),
      clips: [],
    });
  }
  if (generation?.kind === "video") {
    const frames: StudioDetailImage[] = [];
    if (generation.startImage) {
      frames.push({ url: generation.startImage, label: isZh ? "首帧" : "Start" });
    }
    if (generation.endImage) {
      frames.push({ url: generation.endImage, label: isZh ? "尾帧" : "End" });
    }
    if (frames.length === 1) {
      groups.push({
        label: isZh ? "首帧" : "Start frame",
        images: [{ url: frames[0].url }],
        clips: [],
      });
    } else if (frames.length > 1) {
      groups.push({ label: isZh ? "首尾帧" : "Frames", images: frames, clips: [] });
    }
    const clips = [
      ...generation.referenceVideos.map((clip) =>
        isZh
          ? `视频 ${clip.durationSeconds.toFixed(1)} 秒`
          : `Video ${clip.durationSeconds.toFixed(1)}s`,
      ),
      ...generation.referenceAudios.map((clip) =>
        isZh
          ? `音频 ${clip.durationSeconds.toFixed(1)} 秒`
          : `Audio ${clip.durationSeconds.toFixed(1)}s`,
      ),
    ];
    if (generation.referenceImages.length > 0 || clips.length > 0) {
      groups.push({
        label: isZh ? "参考素材" : "References",
        images: generation.referenceImages.map((url) => ({ url })),
        clips,
      });
    }
  }
  return groups;
}
