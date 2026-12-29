import {
  CaretDown,
  Check,
  MagnifyingGlass,
  SlidersHorizontal,
  Timer,
  X,
} from "@phosphor-icons/react";
import type {
  AspectRatio,
  ImageBackground,
  ImageSize,
  MidjourneyOptions,
  QuoteRuntimeOptions,
  VideoAspectRatio,
} from "@repo/shared";
import { useEffect, useMemo, useState } from "react";
import { AspectRatioIcon } from "@/components/canvas/aspect-ratio-icon";
import { GptImageSizeInput } from "@/components/canvas/gpt-image-size-input";
import { LongImageSettings } from "@/components/canvas/long-image-settings";
import { MidjourneySettings } from "@/components/canvas/midjourney-settings";
import { VideoDurationSlider } from "@/components/canvas/video-duration-slider";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useActiveReleaseCampaigns } from "@/hooks/use-release-campaign-launch";
import { isComposingKey } from "@/lib/ime-keyboard";
import { getLaunchModelIds } from "@/lib/release-campaign";
import { cn } from "@/lib/utils";
import { StudioModelFamilyIcon } from "./studio-icons";
import {
  formatStudioUsd,
  quoteStudioModelMinMicroUsd,
  type StudioImageModelSpec,
  type StudioLocale,
  type StudioLongImageState,
  type StudioMediaKind,
  type StudioModelGroup,
  type StudioVideoModelSpec,
} from "./studio-models";

const POPOVER_SURFACE_CLASS =
  "rounded-2xl border border-border/80 bg-popover p-0 text-popover-foreground shadow-[0_24px_60px_-16px_rgba(0,0,0,0.45)] dark:border-white/14 dark:bg-[#1f1f24] dark:shadow-[0_24px_60px_-16px_rgba(0,0,0,0.88)]";

export const STUDIO_PILL_CLASS =
  "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-white/[0.06] px-2.5 text-[12.5px] font-medium text-foreground/90 transition-colors";
const TRIGGER_PILL_CLASS = `${STUDIO_PILL_CLASS} hover:bg-white/[0.1] hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:bg-white/[0.12]`;

const STANDARD_RATIO_ICONS = new Set([
  "auto",
  "1:1",
  "3:2",
  "2:3",
  "4:3",
  "3:4",
  "5:4",
  "4:5",
  "16:9",
  "9:16",
  "21:9",
]);

const GROUP_ORDER: readonly StudioModelGroup[] = [
  "recommended",
  "motion",
  "cinematic",
  "fast",
  "specialized",
];

const GROUP_LABELS: Record<StudioModelGroup, { en: string; "zh-CN": string }> = {
  recommended: { en: "Recommended", "zh-CN": "推荐主力" },
  motion: { en: "Motion & Omni", "zh-CN": "动作与全能参考" },
  cinematic: { en: "Flagship & Cinema", "zh-CN": "旗舰与影院" },
  fast: { en: "Fast & Value", "zh-CN": "极速高性价比" },
  specialized: { en: "Specialized", "zh-CN": "专攻特色" },
};

const LOCKED_GROUP_LABEL = { en: "Needs another key", "zh-CN": "需要其他密钥" };

const BACKGROUND_OPTIONS: readonly {
  value: ImageBackground;
  en: string;
  "zh-CN": string;
}[] = [
  { value: "auto", en: "Auto", "zh-CN": "自动" },
  { value: "transparent", en: "Transparent PNG", "zh-CN": "透明底 PNG" },
  { value: "opaque", en: "Opaque", "zh-CN": "不透明" },
];

export function StudioRatioIcon({
  ratio,
  size = 22,
  active,
  className,
}: {
  ratio: string;
  size?: number;
  active?: boolean;
  className?: string;
}) {
  if (STANDARD_RATIO_ICONS.has(ratio)) {
    return <AspectRatioIcon ratio={ratio} size={size} active={active} className={className} />;
  }
  const match = /^(\d+):(\d+)$/.exec(ratio);
  if (!match) {
    return <AspectRatioIcon ratio="1:1" size={size} active={active} className={className} />;
  }
  const w = Number(match[1]);
  const h = Number(match[2]);
  const maxDim = size * 0.78;
  const scale = maxDim / Math.max(w, h);
  const rectW = Math.max(3, Math.round(w * scale));
  const rectH = Math.max(3, Math.round(h * scale));
  const x = (size - rectW) / 2;
  const y = (size - rectH) / 2;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={className}
      aria-hidden="true"
    >
      <rect
        x={x}
        y={y}
        width={rectW}
        height={rectH}
        rx={1.5}
        ry={1.5}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        opacity={active ? 1 : 0.55}
      />
    </svg>
  );
}

function pickDurationPresets(durations: readonly number[]): number[] {
  if (durations.length <= 5) return [...durations];
  const min = durations[0];
  const max = durations[durations.length - 1];
  const candidates = [min, 5, 8, 10, 15, 20, 30, max];
  const result: number[] = [];
  for (const val of candidates) {
    if (durations.includes(val) && !result.includes(val)) {
      result.push(val);
    }
  }
  if (result.length <= 5) return result;
  return [
    result[0],
    result[1],
    result[Math.floor(result.length / 2)],
    result[result.length - 2],
    result[result.length - 1],
  ];
}

interface StudioModelPopoverProps {
  locale: StudioLocale;
  kind: StudioMediaKind;
  videoModels: readonly StudioVideoModelSpec[];
  imageModels: readonly StudioImageModelSpec[];
  activeVideoModel: StudioVideoModelSpec;
  activeImageModel: StudioImageModelSpec;
  onSelectVideoModel: (modelId: string) => void;
  onSelectImageModel: (modelId: string) => void;
  quoteRuntime?: QuoteRuntimeOptions;
  lockedModels?: ReadonlyMap<string, string>;
}

export function StudioModelPopover({
  locale,
  kind,
  videoModels,
  imageModels,
  activeVideoModel,
  activeImageModel,
  onSelectVideoModel,
  onSelectImageModel,
  quoteRuntime,
  lockedModels,
}: StudioModelPopoverProps) {
  const isZh = locale === "zh-CN";
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [prevKind, setPrevKind] = useState(kind);
  const activeModel = kind === "video" ? activeVideoModel : activeImageModel;
  const models = kind === "video" ? videoModels : imageModels;
  const launchModelIds = getLaunchModelIds(useActiveReleaseCampaigns(Number.POSITIVE_INFINITY));

  if (prevKind !== kind) {
    setPrevKind(kind);
    setQuery("");
    setHighlightedIndex(0);
  }

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = models.filter((model) => {
      if (!q) return true;
      return (
        model.name.toLowerCase().includes(q) ||
        model.shortName.toLowerCase().includes(q) ||
        model.id.toLowerCase().includes(q) ||
        model.badge.en.toLowerCase().includes(q) ||
        model.badge["zh-CN"].toLowerCase().includes(q) ||
        model.tagline.en.toLowerCase().includes(q) ||
        model.tagline["zh-CN"].toLowerCase().includes(q)
      );
    });

    const usable = filtered.filter((item) => !lockedModels?.has(item.id));
    const locked = filtered.filter((item) => lockedModels?.has(item.id));
    return [
      ...GROUP_ORDER.map((group) => ({
        label: GROUP_LABELS[group],
        items: usable.filter((item) => item.group === group),
      })),
      { label: LOCKED_GROUP_LABEL, items: locked },
    ].filter((section) => section.items.length > 0);
  }, [models, query, lockedModels]);

  const flatModels = useMemo(() => grouped.flatMap((section) => section.items), [grouped]);

  useEffect(() => {
    if (!open) return;
    const currentIdx = flatModels.findIndex((item) => item.id === activeModel.id);
    setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
  }, [open, activeModel.id, flatModels]);

  useEffect(() => {
    if (!open) return;
    const target = flatModels[highlightedIndex];
    if (!target) return;
    document.getElementById(`studio-model-opt-${target.id}`)?.scrollIntoView({ block: "nearest" });
  }, [open, highlightedIndex, flatModels]);

  const startingPrices = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const model of models) {
      map.set(model.id, formatStudioUsd(quoteStudioModelMinMicroUsd(model, quoteRuntime)));
    }
    return map;
  }, [models, quoteRuntime]);

  const selectModelById = (modelId: string) => {
    if (kind === "video") onSelectVideoModel(modelId);
    else onSelectImageModel(modelId);
    setQuery("");
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={models.length === 0}
          data-studio-model-trigger
          aria-label={
            models.length === 0
              ? isZh
                ? "暂无可用模型"
                : "No models available"
              : isZh
                ? `选择模型，当前 ${activeModel.name}`
                : `Select model ${activeModel.name}`
          }
          className={TRIGGER_PILL_CLASS}
        >
          <StudioModelFamilyIcon
            modelId={activeModel.id}
            size={14}
            className="text-foreground/90"
          />
          <span className="max-w-[132px] truncate">
            {models.length === 0 ? (isZh ? "暂无可用模型" : "Unavailable") : activeModel.shortName}
          </span>
          <CaretDown className="size-3 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        side="top"
        align="start"
        sideOffset={10}
        collisionPadding={12}
        data-studio-model-popover
        className={cn(POPOVER_SURFACE_CLASS, "w-[min(400px,calc(100vw-1.5rem))] overflow-hidden")}
      >
        <div className="border-b border-white/10 p-2.5">
          <div className="relative flex items-center">
            <MagnifyingGlass className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
            <input
              type="text"
              role="combobox"
              aria-expanded={open}
              aria-controls="studio-model-listbox"
              aria-autocomplete="list"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (isComposingKey(event.nativeEvent) || flatModels.length === 0) return;
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setHighlightedIndex((prev) => (prev + 1) % flatModels.length);
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setHighlightedIndex((prev) => (prev - 1 + flatModels.length) % flatModels.length);
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  const target = flatModels[highlightedIndex];
                  if (target) selectModelById(target.id);
                }
              }}
              aria-activedescendant={
                flatModels[highlightedIndex]
                  ? `studio-model-opt-${flatModels[highlightedIndex].id}`
                  : undefined
              }
              data-studio-model-search
              placeholder={
                kind === "video"
                  ? isZh
                    ? `搜索 ${videoModels.length} 个视频模型…`
                    : `Search ${videoModels.length} video models…`
                  : isZh
                    ? `搜索 ${imageModels.length} 个图片模型…`
                    : `Search ${imageModels.length} image models…`
              }
              className="h-8 w-full rounded-xl border border-white/10 bg-white/[0.05] pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground focus:border-white/30 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={isZh ? "清空搜索" : "Clear search"}
                className="absolute right-2 flex size-4 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            ) : null}
          </div>
        </div>

        <div
          id="studio-model-listbox"
          role="listbox"
          aria-label={isZh ? "选择模型" : "Select model"}
          className="max-h-[min(390px,calc(var(--radix-popover-content-available-height,65dvh)-64px))] overflow-y-auto p-1.5"
        >
          {grouped.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <p className="text-xs text-muted-foreground">
                {isZh ? "没有匹配的模型" : "No matching models"}
              </p>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-[11px] text-foreground hover:bg-white/[0.1]"
              >
                {isZh ? "重置搜索" : "Clear search"}
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {grouped.map(({ label, items }) => (
                <div key={label.en} className="space-y-1">
                  <p className="px-2.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
                    {label[locale]}
                  </p>
                  {items.map((model) => {
                    const selected = model.id === activeModel.id;
                    const highlighted = flatModels[highlightedIndex]?.id === model.id;
                    const missingKey = lockedModels?.get(model.id);
                    const price = startingPrices.get(model.id);

                    return (
                      <button
                        key={model.id}
                        id={`studio-model-opt-${model.id}`}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        data-studio-model-option={model.id}
                        data-highlighted={highlighted ? "true" : undefined}
                        onMouseEnter={() => {
                          const idx = flatModels.findIndex((entry) => entry.id === model.id);
                          if (idx >= 0) setHighlightedIndex(idx);
                        }}
                        onClick={() => selectModelById(model.id)}
                        className={cn(
                          "flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                          selected
                            ? "bg-white/[0.12] ring-1 ring-white/20"
                            : highlighted
                              ? "bg-white/[0.09]"
                              : "hover:bg-white/[0.06]",
                        )}
                      >
                        <div
                          className={cn(
                            "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/50 dark:border-white/8 dark:bg-white/[0.06]",
                            selected ? "text-foreground" : "text-foreground/80",
                          )}
                        >
                          <StudioModelFamilyIcon modelId={model.id} size={14} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="min-w-0 truncate text-xs font-semibold text-foreground">
                                {model.name}
                              </span>
                              {launchModelIds.has(model.id) ? (
                                <span
                                  data-studio-model-new
                                  className="shrink-0 rounded border border-border px-1 py-0.5 text-[9px] font-medium leading-none text-foreground dark:border-white/20"
                                >
                                  NEW
                                </span>
                              ) : null}
                              <span className="min-w-0 shrink-[9999] truncate text-[11.5px] text-muted-foreground">
                                {model.badge[locale]}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {missingKey ? (
                                <span
                                  data-studio-model-locked
                                  className="text-[11.5px] font-medium text-muted-foreground"
                                >
                                  {isZh ? `${missingKey} 密钥` : `${missingKey} key`}
                                </span>
                              ) : price ? (
                                <span className="text-[11.5px] font-medium text-muted-foreground tabular-nums">
                                  {isZh ? `${price}起` : `${price}+`}
                                </span>
                              ) : null}
                              {selected ? (
                                <Check className="size-3.5 text-foreground" weight="bold" />
                              ) : null}
                            </div>
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-[11.5px] text-muted-foreground">
                            {model.tagline[locale]}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface StudioAspectRatioPopoverProps {
  locale: StudioLocale;
  value: AspectRatio | VideoAspectRatio;
  options: readonly (AspectRatio | VideoAspectRatio)[];
  onChange: (value: string) => void;
  supportsCustomDimensions?: boolean;
  width?: number;
  height?: number;
  onDimensionsChange?: (width: number | undefined, height: number | undefined) => void;
  disabled?: boolean;
}

export function StudioAspectRatioPopover({
  locale,
  value,
  options,
  onChange,
  supportsCustomDimensions = false,
  width,
  height,
  onDimensionsChange,
  disabled = false,
}: StudioAspectRatioPopoverProps) {
  const isZh = locale === "zh-CN";
  const [open, setOpen] = useState(false);

  const triggerLabel =
    supportsCustomDimensions && value !== "auto" && width && height
      ? `${width}×${height}`
      : value === "auto"
        ? isZh
          ? "自动比例"
          : "Auto"
        : value;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          data-studio-ratio-trigger
          aria-label={isZh ? `画面比例，当前 ${triggerLabel}` : `Aspect ratio ${triggerLabel}`}
          className={cn(TRIGGER_PILL_CLASS, "tabular-nums")}
        >
          <StudioRatioIcon ratio={value} size={14} active className="shrink-0 text-foreground/90" />
          <span>{triggerLabel}</span>
          <CaretDown className="size-2.5 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        side="top"
        align="start"
        sideOffset={10}
        collisionPadding={12}
        data-studio-ratio-popover
        className={cn(
          POPOVER_SURFACE_CLASS,
          "max-h-[min(440px,calc(var(--radix-popover-content-available-height,70dvh)-12px))] overflow-y-auto",
          supportsCustomDimensions
            ? "w-[min(320px,calc(100vw-1.5rem))] p-3.5"
            : "w-[min(320px,calc(100vw-1.5rem))] p-3",
        )}
      >
        <div className="mb-2.5 flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {supportsCustomDimensions
              ? isZh
                ? "画面尺寸与比例"
                : "Dimensions & Ratio"
              : isZh
                ? "画面比例"
                : "Aspect Ratio"}
          </p>
          <span className="text-[11px] font-medium text-foreground/80 tabular-nums">
            {triggerLabel}
          </span>
        </div>

        {supportsCustomDimensions ? (
          <GptImageSizeInput
            width={width ?? 1024}
            height={height ?? 1024}
            isAuto={value === "auto"}
            onAutoChange={() => {
              onChange("auto");
              onDimensionsChange?.(undefined, undefined);
            }}
            onPresetChange={(ratio) => {
              onChange(ratio);
            }}
            onChange={(w, h) => {
              onDimensionsChange?.(w, h);
            }}
          />
        ) : (
          <div
            role="listbox"
            aria-label={isZh ? "选择画面比例" : "Select aspect ratio"}
            className={cn("grid gap-1.5", options.length <= 3 ? "grid-cols-3" : "grid-cols-4")}
          >
            {options.map((ratio) => {
              const selected = ratio === value;
              return (
                <button
                  key={ratio}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-studio-ratio-option={ratio}
                  onClick={() => {
                    onChange(ratio);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                    selected
                      ? "border-white/30 bg-white/[0.12] text-foreground"
                      : "border-border/60 bg-muted/40 text-muted-foreground hover:border-foreground/25 hover:bg-accent/70 hover:text-foreground dark:border-white/8 dark:bg-white/[0.03] dark:hover:border-white/20 dark:hover:bg-white/[0.08]",
                  )}
                >
                  <StudioRatioIcon ratio={ratio} size={22} active={selected} />
                  <span className="text-[11.5px] font-medium leading-none tabular-nums">
                    {ratio === "auto" ? (isZh ? "自动" : "Auto") : ratio}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

interface StudioDurationPopoverProps {
  locale: StudioLocale;
  value: number;
  options: readonly number[];
  onChange: (duration: number) => void;
  getOptionPrice: (duration: number) => number | null;
  disabled?: boolean;
}

export function StudioDurationPopover({
  locale,
  value,
  options,
  onChange,
  getOptionPrice,
  disabled = false,
}: StudioDurationPopoverProps) {
  const isZh = locale === "zh-CN";
  const [open, setOpen] = useState(false);
  const useSlider = options.length > 6;
  const presets = useMemo(() => pickDurationPresets(options), [options]);
  const livePrice = formatStudioUsd(getOptionPrice(value));
  const canOpen = !disabled && options.length > 1;

  return (
    <Popover
      open={canOpen ? open : false}
      onOpenChange={(next) => (canOpen ? setOpen(next) : undefined)}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={!canOpen}
          data-studio-duration-trigger
          aria-label={isZh ? `视频时长，当前 ${value} 秒` : `Duration ${value}s`}
          className={cn(TRIGGER_PILL_CLASS, "tabular-nums")}
        >
          <Timer className="size-3.5 shrink-0 text-muted-foreground" />
          <span>{value}s</span>
          {canOpen ? <CaretDown className="size-2.5 shrink-0 text-muted-foreground" /> : null}
        </button>
      </PopoverTrigger>

      <PopoverContent
        side="top"
        align="start"
        sideOffset={10}
        collisionPadding={12}
        data-studio-duration-popover
        className={cn(
          POPOVER_SURFACE_CLASS,
          "max-h-[min(440px,calc(var(--radix-popover-content-available-height,70dvh)-12px))] overflow-y-auto",
          useSlider ? "w-[min(320px,calc(100vw-1.5rem))] p-3.5" : "w-[220px] p-1.5",
        )}
      >
        {useSlider ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                {isZh ? "视频时长" : "Duration"}
              </p>
              {livePrice ? (
                <span className="rounded-full bg-white/[0.12] px-2 py-0.5 text-[11px] font-semibold text-foreground tabular-nums">
                  {livePrice}
                </span>
              ) : null}
            </div>

            <VideoDurationSlider
              value={value}
              options={options}
              onChange={onChange}
              ariaLabel={isZh ? "调整视频时长" : "Adjust video duration"}
            />

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {presets.map((preset) => {
                const selected = preset === value;
                return (
                  <button
                    key={preset}
                    type="button"
                    data-studio-duration-preset={preset}
                    onClick={() => onChange(preset)}
                    className={cn(
                      "rounded-lg border px-2 py-1 text-[11px] font-medium tabular-nums transition-colors",
                      selected
                        ? "border-white/30 bg-white/[0.12] text-foreground"
                        : "border-border/60 bg-muted/40 text-muted-foreground hover:border-foreground/25 hover:text-foreground dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-white/20",
                    )}
                  >
                    {preset}s
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div
            role="listbox"
            aria-label={isZh ? "选择视频时长" : "Select duration"}
            className="space-y-0.5"
          >
            <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {isZh ? "视频时长" : "Duration"}
            </p>
            {options.map((duration) => {
              const selected = duration === value;
              const price = formatStudioUsd(getOptionPrice(duration));
              return (
                <button
                  key={duration}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-studio-duration-option={duration}
                  onClick={() => {
                    onChange(duration);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-xs transition-colors",
                    selected
                      ? "bg-white/[0.12] font-semibold text-foreground"
                      : "text-foreground/85 hover:bg-accent/70 dark:hover:bg-white/[0.06]",
                  )}
                >
                  <span className="tabular-nums">{duration}s</span>
                  <div className="flex items-center gap-2">
                    {price ? (
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {price}
                      </span>
                    ) : null}
                    {selected ? <Check className="size-3.5 text-foreground" weight="bold" /> : null}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

export interface StudioSelectOption<T extends string | number> {
  value: T;
  label: string;
  description?: string;
  priceMicroUsd?: number | null;
}

interface StudioSelectPopoverProps<T extends string | number> {
  title: string;
  triggerLabel: string;
  ariaLabel: string;
  dataTestId: string;
  value: T;
  options: readonly StudioSelectOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  icon?: React.ReactNode;
  footerHint?: string;
}

export function StudioSelectPopover<T extends string | number>({
  title,
  triggerLabel,
  ariaLabel,
  dataTestId,
  value,
  options,
  onChange,
  disabled = false,
  icon,
  footerHint,
}: StudioSelectPopoverProps<T>) {
  const [open, setOpen] = useState(false);
  const canOpen = !disabled && options.length > 1;

  return (
    <Popover
      open={canOpen ? open : false}
      onOpenChange={(next) => (canOpen ? setOpen(next) : undefined)}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={!canOpen}
          data-studio-select-trigger={dataTestId}
          aria-label={ariaLabel}
          className={cn(TRIGGER_PILL_CLASS, "tabular-nums")}
        >
          {icon}
          <span>{triggerLabel}</span>
          {canOpen ? <CaretDown className="size-2.5 shrink-0 text-muted-foreground" /> : null}
        </button>
      </PopoverTrigger>

      <PopoverContent
        side="top"
        align="start"
        sideOffset={10}
        collisionPadding={12}
        data-studio-select-popover={dataTestId}
        className={cn(
          POPOVER_SURFACE_CLASS,
          "max-h-[min(440px,calc(var(--radix-popover-content-available-height,70dvh)-12px))] w-[240px] overflow-y-auto p-1.5",
        )}
      >
        <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {title}
        </p>
        <div role="listbox" aria-label={title} className="space-y-0.5">
          {options.map((option) => {
            const selected = option.value === value;
            const price = formatStudioUsd(option.priceMicroUsd);
            return (
              <button
                key={String(option.value)}
                type="button"
                role="option"
                aria-selected={selected}
                data-studio-select-option={`${dataTestId}:${String(option.value)}`}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "bg-white/[0.12] text-foreground"
                    : "text-foreground/85 hover:bg-accent/70 dark:hover:bg-white/[0.06]",
                )}
              >
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-xs leading-tight",
                      selected ? "font-semibold" : "font-medium",
                    )}
                  >
                    {option.label}
                  </p>
                  {option.description ? (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{option.description}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {price ? (
                    <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                      {price}
                    </span>
                  ) : null}
                  {selected ? <Check className="size-3.5 text-foreground" weight="bold" /> : null}
                </div>
              </button>
            );
          })}
        </div>
        {footerHint ? (
          <p className="mt-1 border-t border-white/8 px-2.5 pb-1.5 pt-2 text-[11.5px] leading-snug text-muted-foreground">
            {footerHint}
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

interface StudioAdvancedPopoverProps {
  locale: StudioLocale;
  model: StudioImageModelSpec;
  background: ImageBackground;
  onBackgroundChange: (background: ImageBackground) => void;
  midjourneyOptions: MidjourneyOptions;
  onMidjourneyOptionsChange: (options: MidjourneyOptions) => void;
  imageSize: ImageSize;
  onImageSizeChange: (size: ImageSize) => void;
  longImageOptions: StudioLongImageState;
  onLongImageOptionsChange: (options: StudioLongImageState) => void;
  referenceCount: number;
}

export function StudioAdvancedPopover({
  locale,
  model,
  background,
  onBackgroundChange,
  midjourneyOptions,
  onMidjourneyOptionsChange,
  imageSize,
  onImageSizeChange,
  longImageOptions,
  onLongImageOptionsChange,
  referenceCount,
}: StudioAdvancedPopoverProps) {
  const isZh = locale === "zh-CN";
  const [open, setOpen] = useState(false);

  const hasMidjourney = model.supportsHd || model.supportsRaw || model.supportsReferenceStrength;
  const hasAny = model.supportsBackground || hasMidjourney || model.longImage;
  if (!hasAny) return null;

  let summary = isZh ? "模型选项" : "Options";
  let isActive = false;

  if (model.longImage) {
    const skillText =
      longImageOptions.skill === "ecommerce"
        ? isZh
          ? "电商长图"
          : "Ecommerce"
        : isZh
          ? "网页长图"
          : "Webpage";
    summary = `${skillText} · ${imageSize}`;
    isActive = true;
  } else if (hasMidjourney) {
    const parts: string[] = [];
    if (model.supportsHd && midjourneyOptions.hd) parts.push("HD");
    if (model.supportsRaw && midjourneyOptions.raw) parts.push("Raw");
    if (parts.length > 0) {
      summary = parts.join(" · ");
      isActive = true;
    } else {
      summary = isZh ? "MJ 选项" : "MJ Options";
    }
  } else if (model.supportsBackground) {
    if (background === "transparent") {
      summary = isZh ? "透明底" : "Transparent";
      isActive = true;
    } else if (background === "opaque") {
      summary = isZh ? "不透明" : "Opaque";
      isActive = true;
    } else {
      summary = isZh ? "背景" : "Background";
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-studio-advanced-trigger
          aria-label={isZh ? `模型专属设置，当前 ${summary}` : `Model options ${summary}`}
          className={cn(TRIGGER_PILL_CLASS, isActive && "bg-white/[0.12] text-foreground")}
        >
          <SlidersHorizontal className="size-3.5 shrink-0 text-muted-foreground" />
          <span>{summary}</span>
          <CaretDown className="size-2.5 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        side="top"
        align="start"
        sideOffset={10}
        collisionPadding={12}
        data-studio-advanced-popover
        className={cn(
          POPOVER_SURFACE_CLASS,
          "max-h-[min(440px,calc(var(--radix-popover-content-available-height,70dvh)-12px))] w-[min(310px,calc(100vw-1.5rem))] overflow-y-auto",
        )}
      >
        {model.supportsBackground ? (
          <div className="p-3.5">
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {isZh ? "背景模式" : "Background"}
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.05] p-1">
              {BACKGROUND_OPTIONS.map((option) => {
                const selected = option.value === background;
                return (
                  <button
                    key={option.value}
                    type="button"
                    data-studio-background-option={option.value}
                    onClick={() => onBackgroundChange(option.value)}
                    className={cn(
                      "rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors",
                      selected
                        ? "bg-white/[0.16] text-foreground ring-1 ring-white/20"
                        : "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground",
                    )}
                  >
                    {option[locale]}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11.5px] leading-snug text-muted-foreground">
              {isZh
                ? "选择透明底可直接输出带 Alpha 通道的免抠 PNG。"
                : "Transparent outputs a clean RGBA PNG ready for compositing."}
            </p>
          </div>
        ) : null}

        {hasMidjourney ? (
          <MidjourneySettings
            currentModel={model.config}
            options={midjourneyOptions}
            setOptions={onMidjourneyOptionsChange}
            setImageSize={onImageSizeChange}
            hasReferenceImages={referenceCount > 0}
          />
        ) : null}

        {model.longImage ? (
          <LongImageSettings
            skill={longImageOptions.skill}
            setSkill={(skill) => onLongImageOptionsChange({ ...longImageOptions, skill })}
            length={longImageOptions.length}
            setLength={(length) => onLongImageOptionsChange({ ...longImageOptions, length })}
            singleRole={longImageOptions.singleRole}
            setSingleRole={(singleRole) =>
              onLongImageOptionsChange({ ...longImageOptions, singleRole })
            }
            referenceCount={referenceCount}
            imageSize={imageSize}
            setImageSize={onImageSizeChange}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
