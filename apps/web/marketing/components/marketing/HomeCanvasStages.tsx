import {
  ArrowsClockwise,
  ArrowsOut,
  ArrowUp,
  At,
  CaretDown,
  Cursor,
  Eye,
  FrameCorners,
  ImageSquare,
  MagicWand,
  MapPin,
  PencilSimple,
  SelectionForeground,
  SidebarSimple,
  StackSimple,
} from "@phosphor-icons/react";
import { type ReactNode, useEffect, useState } from "react";
import { AgentIcon } from "@/components/canvas/agent-icon";
import { CdnImage } from "@/components/common/cdn-image";
import { getLocalizedPublicPath } from "@/lib/public-locale";
import type {
  HomeCanvasShowcaseLocaleCopy,
  RefineToolTabId,
} from "../../data/locales/home-canvas-showcase";
import { homeCapabilitiesCopy } from "../../data/locales/home-capabilities";
import { homeStudioStoryCopy, homeStudioStoryMedia } from "../../data/locales/home-studio-story";
import type { MarketingLocale } from "../../lib/i18n";

type StageProps = {
  locale: MarketingLocale;
  copy: HomeCanvasShowcaseLocaleCopy;
};

function CanvasStageFrame({
  title,
  badge,
  children,
}: {
  title: string;
  badge: string;
  children: ReactNode;
}) {
  return (
    <div className="canvas-stage-frame group/stage relative overflow-hidden rounded-[1.5rem] border border-white/12 bg-[#0c0d12] text-zinc-100 shadow-[0_30px_90px_-32px_rgba(0,0,0,0.85)]">
      {/* Subtle top window bar */}
      <div className="relative z-20 flex items-center justify-between gap-2 border-b border-white/8 bg-[#11131a]/92 px-4 py-2.5 text-[11px]">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="h-2 w-2 rounded-full bg-white/18" />
            <span className="h-2 w-2 rounded-full bg-white/18" />
            <span className="h-2 w-2 rounded-full bg-white/18" />
          </span>
          <span className="truncate font-medium text-zinc-200">{title}</span>
        </div>
        <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
          {badge}
        </span>
      </div>

      {/* Dot-grid canvas interior */}
      <div className="home-canvas-dot-grid relative min-h-[21rem] w-full overflow-hidden sm:min-h-[24.5rem]">
        {children}
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   STAGE 1: Reference Card & Style Lock
   Animated prototype + Reference Card + flowing Bézier wire + locked composer
   ────────────────────────────────────────────────────────────────────────── */
export function ReferenceLockStage({ locale, copy }: StageProps) {
  const storyCopy = homeStudioStoryCopy[locale];
  const row = copy.rows[0];

  return (
    <CanvasStageFrame title={row.stageTitle} badge={row.stageBadge}>
      <div className="relative flex h-[21rem] items-center justify-center px-4 pb-10 sm:h-[24.5rem] sm:px-7">
        {/* Flowing SVG connection wire */}
        <svg
          viewBox="0 0 640 340"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <path
            d="M 244 156 C 296 156, 304 156, 356 156"
            stroke="hsl(var(--marketing-accent-stage))"
            strokeWidth="2"
            strokeDasharray="6 6"
            strokeLinecap="round"
            className="canvas-wire-dash"
          />
          <circle cx="244" cy="156" r="4" fill="hsl(var(--marketing-accent-stage))" />
          <circle cx="356" cy="156" r="4" fill="hsl(var(--marketing-accent-stage-soft))" />
        </svg>

        <div className="relative z-10 flex w-full max-w-[38rem] items-center justify-between gap-4 sm:gap-8">
          {/* Reference Card */}
          <div className="canvas-float-slow w-[46%] rounded-2xl border border-[hsl(var(--marketing-accent-stage))]/45 bg-[#151822]/96 p-3 shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
            <div className="flex items-center justify-between text-[11px] text-zinc-300">
              <span className="truncate font-semibold">{storyCopy.refCardTitle}</span>
              <span className="h-2 w-2 shrink-0 rounded-full bg-[hsl(var(--marketing-accent-stage))] shadow-[0_0_10px_hsl(var(--marketing-accent-stage))]" />
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
              <div className="overflow-hidden rounded-lg border border-white/10">
                <CdnImage
                  src={homeStudioStoryMedia.refLight}
                  alt={storyCopy.refCardSwatches[0]}
                  className="aspect-4/3 w-full object-cover"
                  width={600}
                  height={448}
                />
              </div>
              <div className="overflow-hidden rounded-lg border border-white/10">
                <CdnImage
                  src={homeStudioStoryMedia.refMaterial}
                  alt={storyCopy.refCardSwatches[1]}
                  className="aspect-4/3 w-full object-cover"
                  width={600}
                  height={448}
                />
              </div>
            </div>
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-white/8 pt-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#e5e6e8] ring-1 ring-white/30" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#9a9ea4] ring-1 ring-white/30" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#15161a] ring-1 ring-white/30" />
              <span className="h-2.5 w-2.5 rounded-full bg-[hsl(var(--marketing-accent-stage))]" />
              <span className="ml-auto truncate text-[10.5px] text-zinc-400">
                {storyCopy.refCardPalette}
              </span>
            </div>
            <p className="mt-2 truncate text-[10px] text-[hsl(var(--marketing-accent-stage-soft))]">
              {copy.stageUi.referenceConnected}
            </p>
          </div>

          {/* Prototype Asset Node */}
          <div className="canvas-float-slow-delayed w-[46%] rounded-2xl border border-white/14 bg-[#14161e]/95 p-2.5 shadow-[0_24px_60px_rgba(0,0,0,0.7)]">
            <div className="relative aspect-square overflow-hidden rounded-xl bg-zinc-900">
              <CdnImage
                src={homeStudioStoryMedia.prototype}
                alt="MONO CNC brushed silver headphone prototype"
                className="h-full w-full object-cover"
                width={1024}
                height={1024}
              />
              <span className="absolute right-2 bottom-2 rounded-full border border-white/15 bg-black/75 px-2 py-0.5 text-[9.5px] font-medium text-zinc-100 backdrop-blur-md">
                {copy.stageUi.referenceLockPill}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between px-1 text-[10.5px] tabular-nums text-zinc-400">
              <span className="truncate">{storyCopy.rawFileTag}</span>
              <span className="shrink-0">1024²</span>
            </div>
          </div>
        </div>

        {/* Animated Cursor */}
        <div
          aria-hidden="true"
          className="canvas-cursor-orbit pointer-events-none absolute top-[44%] left-[47%] z-30"
        >
          <Cursor
            weight="fill"
            className="size-4 -rotate-12 text-[hsl(var(--marketing-accent-stage-soft))] drop-shadow-[0_3px_8px_rgba(0,0,0,0.85)]"
          />
        </div>

        {/* Bottom Floating Prompt Chip */}
        <div className="absolute inset-x-4 bottom-3 z-20 mx-auto flex max-w-[34rem] items-center gap-2 rounded-full border border-white/10 bg-[#14161f]/95 px-3.5 py-2 text-[11px] text-zinc-200 shadow-xl backdrop-blur-md">
          <AgentIcon
            working
            className="h-4 w-4 shrink-0 [&_[data-agent-mark-layer='circle']]:fill-[#14161f]"
          />
          <span className="truncate">{storyCopy.agentInstruction}</span>
        </div>
      </div>
    </CanvasStageFrame>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   STAGE 2: Multi-Model Side-by-Side Comparison
   Interactive & auto-cycling 3-model canvas board
   ────────────────────────────────────────────────────────────────────────── */
export function MultiModelCompareStage({ locale, copy }: StageProps) {
  const storyCopy = homeStudioStoryCopy[locale];
  const row = copy.rows[1];
  const [selectedIdx, setSelectedIdx] = useState(1);
  const [userPicked, setUserPicked] = useState(false);

  const items = [
    { src: homeStudioStoryMedia.compareBright, pick: storyCopy.comparePicks[0] },
    { src: homeStudioStoryMedia.compareDark, pick: storyCopy.comparePicks[1] },
    { src: homeStudioStoryMedia.compareConcrete, pick: storyCopy.comparePicks[2] },
  ] as const;

  useEffect(() => {
    if (userPicked) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setSelectedIdx((current) => (current + 1) % 3);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [userPicked]);

  return (
    <CanvasStageFrame title={row.stageTitle} badge={row.stageBadge}>
      <div className="flex h-[21rem] flex-col justify-between p-4 sm:h-[24.5rem] sm:p-6">
        {/* Shared Brief Pill */}
        <div className="mx-auto flex w-full max-w-[34rem] items-center gap-2 rounded-xl border border-white/10 bg-[#141720]/95 px-3.5 py-2 text-[11px] shadow-lg">
          <span className="shrink-0 rounded-md bg-[hsl(var(--marketing-accent-stage))]/20 px-2 py-0.5 text-[11px] font-medium text-[hsl(var(--marketing-accent-stage-soft))]">
            {copy.stageUi.promptDispatchLabel}
          </span>
          <span className="truncate text-zinc-300">{copy.stageUi.comparePrompt}</span>
        </div>

        {/* Animated Fan-out Signal Wires */}
        <svg
          viewBox="0 0 600 34"
          fill="none"
          aria-hidden="true"
          className="mx-auto h-7 w-full max-w-[36rem]"
        >
          <path
            d="M 300 2 C 300 18, 100 14, 100 32"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            className="canvas-wire-dash"
          />
          <path
            d="M 300 2 L 300 32"
            stroke="hsl(var(--marketing-accent-stage))"
            strokeWidth="1.8"
            strokeDasharray="4 4"
            className="canvas-wire-dash"
          />
          <path
            d="M 300 2 C 300 18, 500 14, 500 32"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            className="canvas-wire-dash"
          />
        </svg>

        {/* Three Interactive Model Cards */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
          {items.map((item, idx) => {
            const isSelected = selectedIdx === idx;
            return (
              <button
                key={item.pick.model}
                type="button"
                onClick={() => {
                  setSelectedIdx(idx);
                  setUserPicked(true);
                }}
                aria-pressed={isSelected}
                className={`group relative flex flex-col rounded-xl border p-2 text-left transition-all duration-300 focus-visible:outline-2 focus-visible:outline-[hsl(var(--marketing-accent-stage))] ${
                  isSelected
                    ? "-translate-y-1 border-[hsl(var(--marketing-accent-stage))] bg-[#181b25] shadow-[0_18px_40px_rgba(0,0,0,0.6),0_0_0_1px_hsl(var(--marketing-accent-stage)/0.4)]"
                    : "border-white/10 bg-[#12141c]/90 opacity-75 hover:opacity-100"
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-1 text-[10px]">
                  <span className="truncate font-medium text-zinc-100">{item.pick.model}</span>
                  {isSelected ? (
                    <span className="shrink-0 rounded-full bg-[hsl(var(--marketing-accent-stage))] px-1.5 py-0.5 text-[9px] font-semibold text-white">
                      {storyCopy.comparePicks[1].badge}
                    </span>
                  ) : null}
                </div>
                <div className="aspect-square w-full overflow-hidden rounded-lg bg-zinc-900">
                  <CdnImage
                    src={item.src}
                    alt={`${item.pick.model} — ${item.pick.direction}`}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    width={1024}
                    height={1024}
                  />
                </div>
                <span className="mt-1.5 truncate text-[10px] text-zinc-400">
                  {item.pick.direction}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </CanvasStageFrame>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   STAGE 3: Canvas-Aware Design Agent
   Split live canvas + Agent sidebar streaming @selection lookbook cards
   ────────────────────────────────────────────────────────────────────────── */
export function CanvasAgentStage({ locale, copy }: StageProps) {
  const storyCopy = homeStudioStoryCopy[locale];
  const row = copy.rows[2];

  const lookbookImages = [
    homeStudioStoryMedia.lookProfile,
    homeStudioStoryMedia.lookNeck,
    homeStudioStoryMedia.lookFront,
  ] as const;

  return (
    <CanvasStageFrame title={row.stageTitle} badge={row.stageBadge}>
      <div className="grid h-[21rem] grid-cols-1 sm:h-[24.5rem] sm:grid-cols-[minmax(0,1.22fr)_minmax(0,0.88fr)]">
        {/* Left: Canvas Area with Source Hero + Generated Lookbook Strip */}
        <div className="relative flex flex-col justify-center gap-3 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-[hsl(var(--marketing-accent-stage))]/70 bg-zinc-900">
              <CdnImage
                src={homeStudioStoryMedia.compareDark}
                alt="Approved MONO headphone hero still"
                className="h-full w-full object-cover"
                width={256}
                height={256}
              />
            </div>
            <span className="rounded-full border border-[hsl(var(--marketing-accent-stage))]/40 bg-[hsl(var(--marketing-accent-stage))]/14 px-2.5 py-0.5 text-[11px] font-medium text-[hsl(var(--marketing-accent-stage-soft))]">
              {copy.stageUi.agentMention}
            </span>
          </div>

          {/* 3 Lookbook Cards fanned onto the canvas */}
          <div className="grid grid-cols-3 gap-2.5">
            {storyCopy.lookbookCards.map((card, idx) => (
              <div
                key={card.label}
                className="canvas-stagger-card rounded-xl border border-white/12 bg-[#141720]/95 p-1.5 shadow-xl"
                style={{ animationDelay: `${idx * 220}ms` }}
              >
                <div className="aspect-3/4 overflow-hidden rounded-lg bg-zinc-900">
                  <CdnImage
                    src={lookbookImages[idx] ?? lookbookImages[0]}
                    alt={card.alt}
                    className="h-full w-full object-cover"
                    width={768}
                    height={1024}
                  />
                </div>
                <p className="mt-1.5 truncate px-0.5 text-[10.5px] text-zinc-400">{card.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Authentic Berryon Agent Sidebar */}
        <div className="hidden flex-col justify-between border-l border-white/8 bg-[#101218]/96 p-3.5 sm:flex">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between border-b border-white/8 pb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-100">
                <AgentIcon
                  working
                  className="h-4 w-4 shrink-0 [&_[data-agent-mark-layer='circle']]:fill-[#101218]"
                />
                {copy.stageUi.agentHeader}
              </span>
              <SidebarSimple aria-hidden className="size-3.5 text-zinc-500" />
            </div>

            {/* User prompt bubble with @mention chip */}
            <div className="ml-4 rounded-[12px] bg-white/8 px-3 py-2 text-[11px] leading-relaxed text-zinc-100">
              <span className="mr-1 inline-block rounded bg-white/12 px-1.5 py-0.5 text-[10.5px] font-medium text-zinc-100">
                {copy.stageUi.agentMention}
              </span>
              {copy.stageUi.agentUserPrompt}
            </div>

            {/* Authentic vertical process trace */}
            <ol className="ml-[5px] space-y-1.5 border-l border-white/14 pl-2.5">
              {copy.stageUi.agentSteps.map((step, idx) => (
                <li key={step} className="flex items-center gap-1.5 text-[10.5px] text-zinc-300">
                  <span className="shrink-0 text-zinc-400" aria-hidden="true">
                    {idx === 0 ? <Eye className="size-3" /> : null}
                    {idx === 1 ? <ImageSquare className="size-3" /> : null}
                    {idx === 2 ? <PencilSimple className="size-3" /> : null}
                  </span>
                  <span className="truncate">{step}</span>
                </li>
              ))}
            </ol>

            {/* Agent response */}
            <p className="rounded-[12px] border border-white/6 bg-white/4 px-3 py-2 text-[11px] leading-relaxed text-zinc-200">
              {copy.stageUi.agentReply}
            </p>
          </div>

          <div className="flex items-center justify-between rounded-full border border-white/10 bg-[#151822] px-2 py-1 text-[10.5px] text-zinc-300">
            <div className="flex items-center gap-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2 py-0.5 font-medium text-zinc-100">
                <AgentIcon
                  working={false}
                  className="h-3 w-3 shrink-0 text-zinc-100 [&_[data-agent-mark-layer='circle']]:fill-[#222633]"
                />
                <span>Agent</span>
                <CaretDown aria-hidden className="size-2.5 text-zinc-400" />
              </span>
              <At aria-hidden className="ml-0.5 size-3 text-zinc-400" weight="bold" />
            </div>
            <span
              aria-hidden="true"
              className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-100 text-zinc-950"
            >
              <ArrowUp className="size-3" weight="bold" />
            </span>
          </div>
        </div>
      </div>
    </CanvasStageFrame>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   STAGE 4: Direct Canvas Editing — Floating Toolbar, Pin & Remix Sweep
   ────────────────────────────────────────────────────────────────────────── */
export function RemixAnnotateStage({ locale, copy }: StageProps) {
  const row = copy.rows[3];
  const remixVisual = homeCapabilitiesCopy[locale].sections.find((s) => s.id === "remix")?.visual;
  const beforeSrc =
    remixVisual?.kind === "slider"
      ? remixVisual.beforeSrc
      : "/home-capabilities/remix-running-day.webp";
  const afterSrc =
    remixVisual?.kind === "slider"
      ? remixVisual.afterSrc
      : "/home-capabilities/remix-running-night.webp";

  const [manualMode, setManualMode] = useState<"auto" | "before" | "after">("auto");

  const toggleManual = () => {
    setManualMode((prev) => (prev === "before" ? "after" : "before"));
  };

  return (
    <CanvasStageFrame title={row.stageTitle} badge={row.stageBadge}>
      <div className="relative flex h-[21rem] flex-col items-center justify-center gap-3 px-4 py-4 sm:h-[24.5rem] sm:px-6">
        {/* Authentic Floating Canvas Toolbar above selected image */}
        <div className="relative z-20 flex flex-wrap items-center justify-center gap-1 rounded-full border border-white/12 bg-[#141720]/96 px-2 py-1.5 shadow-2xl backdrop-blur-md">
          {copy.stageUi.remixToolbar.map((label, idx) => {
            const isActive = idx === 0;
            return (
              <span
                key={label}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-medium ${
                  isActive
                    ? "bg-[hsl(var(--marketing-accent-stage))] text-white shadow-sm"
                    : "text-zinc-300"
                }`}
              >
                {idx === 0 ? <ArrowsClockwise aria-hidden className="size-3" /> : null}
                {idx === 1 ? <MapPin aria-hidden className="size-3" /> : null}
                {idx === 2 ? <FrameCorners aria-hidden className="size-3" /> : null}
                {idx === 3 ? <StackSimple aria-hidden className="size-3" /> : null}
                {idx === 4 ? <MagicWand aria-hidden className="size-3" /> : null}
                <span>{label}</span>
              </span>
            );
          })}
        </div>

        {/* Selected Image Frame with Auto-Sweeping Remix Curtain + Annotation Pin */}
        <button
          type="button"
          onClick={toggleManual}
          aria-label={copy.stageUi.remixToggleHint}
          className="group relative aspect-16/10 w-full max-w-[30rem] overflow-hidden rounded-2xl border-2 border-[hsl(var(--marketing-accent-stage))]/75 bg-zinc-900 text-left shadow-[0_24px_64px_rgba(0,0,0,0.7)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--marketing-accent-stage))]"
        >
          {/* Base: Daylight Original */}
          <CdnImage
            src={beforeSrc}
            alt="Performance running shoe on a sunlit track before Remix"
            className="h-full w-full object-cover"
            width={1024}
            height={1024}
          />

          {/* Overlay: Blue-Hour Rain Remix clipped smoothly */}
          <div
            className={`absolute inset-0 overflow-hidden ${
              manualMode === "auto"
                ? "canvas-remix-curtain"
                : "transition-[clip-path] duration-500 ease-out"
            }`}
            style={
              manualMode === "before"
                ? { clipPath: "inset(0 100% 0 0)" }
                : manualMode === "after"
                  ? { clipPath: "inset(0 0% 0 0)" }
                  : undefined
            }
          >
            <CdnImage
              src={afterSrc}
              alt="Same running shoe and stride remixed into a blue-hour city street"
              className="h-full w-full object-cover"
              width={1024}
              height={1024}
            />
          </div>

          {/* Animated glowing divider beam (auto mode) */}
          {manualMode === "auto" ? (
            <div
              aria-hidden="true"
              className="canvas-remix-beam pointer-events-none absolute inset-y-0 z-10 w-[2px] bg-[hsl(var(--marketing-accent-stage-soft))] shadow-[0_0_18px_3px_hsl(var(--marketing-accent-stage))]"
            />
          ) : null}

          {/* Numbered Canvas Annotation Pin */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[26%] left-[22%] z-20 flex items-center gap-1.5"
          >
            <span className="canvas-pin-pulse flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[hsl(var(--marketing-accent-stage))] text-[11px] font-semibold tabular-nums text-white shadow-lg">
              1
            </span>
            <span className="hidden max-w-[16rem] truncate rounded-lg border border-white/15 bg-black/82 px-2.5 py-1 text-[10px] text-zinc-100 backdrop-blur-md sm:inline-block">
              {copy.stageUi.remixPinNote}
            </span>
          </div>

          {/* Corner Labels */}
          <span className="pointer-events-none absolute bottom-2.5 left-2.5 z-20 rounded-full border border-white/14 bg-black/75 px-2.5 py-0.5 text-[10px] font-medium text-zinc-200 backdrop-blur-md">
            {copy.stageUi.remixBefore}
          </span>
          <span className="pointer-events-none absolute right-2.5 bottom-2.5 z-20 rounded-full border border-[hsl(var(--marketing-accent-stage))]/50 bg-black/75 px-2.5 py-0.5 text-[10px] font-medium text-[hsl(var(--marketing-accent-stage-soft))] backdrop-blur-md">
            {copy.stageUi.remixAfter}
          </span>
        </button>
      </div>
    </CanvasStageFrame>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   STAGE 5: One-Click Layer Decomposition (Skincare Reflections — 6 Layers)
   Flat photo -> 6 cropped transparent layers aligned to exact bounding boxes
   ────────────────────────────────────────────────────────────────────────── */
export const SKINCARE_SPLIT_SOURCE = "/seedream-layerize/examples/skincare-reflections/source.webp";
export const SKINCARE_SPLIT_BASE = "/seedream-layerize/examples/skincare-reflections/layer-01.webp";

export const SKINCARE_SPLIT_LAYERS = [
  {
    id: "curtain",
    src: "/seedream-layerize/examples/skincare-reflections/layer-02.webp",
    box: { left: "0%", top: "0%", width: "100%", height: "68.07%" },
    explodeClass: "skincare-l1",
    zIndex: 1,
  },
  {
    id: "marble",
    src: "/seedream-layerize/examples/skincare-reflections/layer-03.webp",
    box: { left: "0%", top: "68.16%", width: "100%", height: "31.84%" },
    explodeClass: "skincare-l2",
    zIndex: 2,
  },
  {
    id: "sunglasses",
    src: "/seedream-layerize/examples/skincare-reflections/layer-04.webp",
    box: { left: "64.06%", top: "62.4%", width: "35.94%", height: "13.77%" },
    explodeClass: "skincare-l3",
    zIndex: 3,
  },
  {
    id: "niacinamide",
    src: "/seedream-layerize/examples/skincare-reflections/layer-05.webp",
    box: { left: "27.15%", top: "41.6%", width: "14.26%", height: "36.52%" },
    explodeClass: "skincare-l4",
    zIndex: 4,
  },
  {
    id: "rosehip",
    src: "/seedream-layerize/examples/skincare-reflections/layer-06.webp",
    box: { left: "65.63%", top: "41.6%", width: "14.36%", height: "36.52%" },
    explodeClass: "skincare-l5",
    zIndex: 5,
  },
  {
    id: "shea",
    src: "/seedream-layerize/examples/skincare-reflections/layer-07.webp",
    box: { left: "42.29%", top: "55.37%", width: "22.36%", height: "23.44%" },
    explodeClass: "skincare-l6",
    zIndex: 6,
  },
] as const;

const REVERSED_SKINCARE_LAYERS = [...SKINCARE_SPLIT_LAYERS].reverse();

export function LayerDecomposeStage({ copy }: StageProps) {
  const row = copy.rows[4];
  const [exploded, setExploded] = useState(true);
  const [userLocked, setUserLocked] = useState(false);
  const [activeLayerId, setActiveLayerId] = useState<string>("shea");

  useEffect(() => {
    if (userLocked) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setExploded((prev) => !prev);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [userLocked]);

  return (
    <CanvasStageFrame title={row.stageTitle} badge={row.stageBadge}>
      <div className="flex min-h-[22rem] flex-col justify-between p-4 sm:min-h-[25.5rem] sm:p-5">
        {/* Top Toggle Pill */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex rounded-full border border-white/10 bg-[#141720] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setExploded(false);
                setUserLocked(true);
              }}
              aria-pressed={!exploded}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                !exploded ? "bg-white/14 text-white" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {copy.stageUi.layersFlatLabel}
            </button>
            <button
              type="button"
              onClick={() => {
                setExploded(true);
                setUserLocked(true);
              }}
              aria-pressed={exploded}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                exploded
                  ? "bg-[hsl(var(--marketing-accent-stage))] text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {copy.stageUi.layersSplitLabel}
            </button>
          </div>
          <span className="hidden text-[11px] text-zinc-400 sm:inline">
            {copy.stageUi.layersExportHint}
          </span>
        </div>

        {/* Exploding Cosmetics Layer Rig + Interactive Layers Sidebar */}
        <div className="flex flex-1 items-center justify-center gap-5 pt-2 sm:gap-7">
          <div
            className={`skincare-decomp-rig relative aspect-square w-[14.5rem] shrink-0 overflow-hidden rounded-xl border border-white/14 bg-[#121318] shadow-2xl sm:w-[17.5rem] ${
              exploded ? "is-exploded" : ""
            }`}
          >
            {/* Subtle dark checkerboard backing revealed inside the clipped rounded frame */}
            <div
              className={`story-kv-thumb-alpha absolute inset-0 transition-opacity duration-500 ${
                exploded ? "opacity-100" : "opacity-0"
              }`}
            >
              <CdnImage
                src={SKINCARE_SPLIT_BASE}
                alt=""
                className="h-full w-full object-cover opacity-25"
                width={1024}
                height={1024}
              />
            </div>

            {/* Flat Composite */}
            <div
              className={`absolute inset-0 z-10 transition-opacity duration-500 ${
                exploded ? "opacity-0" : "opacity-100"
              }`}
            >
              <CdnImage
                src={SKINCARE_SPLIT_SOURCE}
                alt="Skincare cosmetics still life before layer separation"
                className="h-full w-full object-cover"
                width={1024}
                height={1024}
              />
            </div>

            {/* 6 Real Separated Transparent Layers aligned to exact bounding boxes */}
            {SKINCARE_SPLIT_LAYERS.map((layer) => {
              const highlighted = exploded && activeLayerId === layer.id;
              return (
                <div
                  key={layer.id}
                  style={{
                    left: layer.box.left,
                    top: layer.box.top,
                    width: layer.box.width,
                    height: layer.box.height,
                    zIndex: highlighted ? 30 : layer.zIndex + 12,
                  }}
                  className={`skincare-layer ${layer.explodeClass} ${
                    highlighted ? "is-highlighted brightness-110" : ""
                  } absolute transition-all duration-700 ${
                    exploded ? "opacity-100" : "pointer-events-none opacity-0"
                  }`}
                >
                  <CdnImage
                    src={layer.src}
                    alt=""
                    className="h-full w-full object-fill"
                    width={1024}
                    height={1024}
                  />
                  {highlighted ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-[4px] border border-dashed border-[hsl(var(--marketing-accent-stage-soft))]/90"
                    >
                      <span className="absolute -top-1 -left-1 h-2 w-2 rounded-full bg-[hsl(var(--marketing-accent-stage-soft))]" />
                      <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-[hsl(var(--marketing-accent-stage-soft))]" />
                      <span className="absolute -bottom-1 -left-1 h-2 w-2 rounded-full bg-[hsl(var(--marketing-accent-stage-soft))]" />
                      <span className="absolute -right-1 -bottom-1 h-2 w-2 rounded-full bg-[hsl(var(--marketing-accent-stage-soft))]" />
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* Interactive 6-Layer Sidebar with Crisp Cropped Thumbnails */}
          <div className="hidden w-[13.5rem] shrink-0 rounded-xl border border-white/10 bg-[#12141c]/95 p-2 md:block">
            <p className="px-1.5 pb-1.5 text-[11px] font-medium text-zinc-400">
              {copy.stageUi.layersPanelTitle}
            </p>
            <ul className="space-y-1">
              {REVERSED_SKINCARE_LAYERS.map((layer, idx) => {
                const isSelected = activeLayerId === layer.id;
                return (
                  <li key={layer.id}>
                    <button
                      type="button"
                      onMouseEnter={() => {
                        setActiveLayerId(layer.id);
                        setExploded(true);
                        setUserLocked(true);
                      }}
                      onClick={() => {
                        setActiveLayerId(layer.id);
                        setExploded(true);
                        setUserLocked(true);
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-[11px] transition-colors ${
                        isSelected
                          ? "bg-[hsl(var(--marketing-accent-stage))]/20 text-white"
                          : "text-zinc-300 hover:bg-white/6"
                      }`}
                    >
                      <span className="story-kv-thumb-alpha flex h-7 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[5px] p-0.5">
                        <CdnImage
                          src={layer.src}
                          alt=""
                          className="h-full w-full object-contain"
                          width={160}
                          height={160}
                        />
                      </span>
                      <span className="truncate">{copy.stageUi.layersNames[idx]}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </CanvasStageFrame>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   STAGE 6: Finishing Tools Suite — Remove BG, Expand 3:2, 4× HD Restore
   Interactive 3-tab live canvas workbench (auto-cycling + clickable)
   Preserves home-capability-remove-background, expand-canvas, upscale IDs!
   ────────────────────────────────────────────────────────────────────────── */
export function RefineToolsStage({ locale, copy }: StageProps) {
  const row = copy.rows[5];
  const tabs = copy.stageUi.refineTabs;
  const [activeTab, setActiveTab] = useState<RefineToolTabId>("remove-background");
  const [userPicked, setUserPicked] = useState(false);

  useEffect(() => {
    if (userPicked) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const order: RefineToolTabId[] = ["remove-background", "expand-canvas", "upscale"];
    const timer = window.setInterval(() => {
      setActiveTab((current) => order[(order.indexOf(current) + 1) % order.length] ?? order[0]);
    }, 4400);
    return () => window.clearInterval(timer);
  }, [userPicked]);

  const currentTabCopy = tabs.find((t) => t.id === activeTab) ?? tabs[0];

  return (
    <CanvasStageFrame title={row.stageTitle} badge={row.stageBadge}>
      <div className="flex min-h-[22rem] flex-col justify-between gap-3 p-4 sm:min-h-[25.5rem] sm:p-5">
        {/* Interactive Tool Tabs (cleanly centered, zero right-edge crowding) */}
        <div className="flex items-center justify-center">
          <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-full border border-white/10 bg-[#141720] p-1">
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`home-capability-${tab.id}`}
                  aria-pressed={isSelected}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setUserPicked(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                    isSelected
                      ? "bg-[hsl(var(--marketing-accent-stage))] text-white"
                      : "text-zinc-300 hover:bg-white/6 hover:text-white"
                  }`}
                >
                  {tab.id === "remove-background" ? (
                    <SelectionForeground aria-hidden className="size-3.5" />
                  ) : null}
                  {tab.id === "expand-canvas" ? (
                    <ArrowsOut aria-hidden className="size-3.5" />
                  ) : null}
                  {tab.id === "upscale" ? <MagicWand aria-hidden className="size-3.5" /> : null}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Animated Tool Viewport */}
        <div className="relative flex flex-1 items-center justify-center py-1">
          {/* TAB 1: Remove Background with animated alpha reveal */}
          {activeTab === "remove-background" ? (
            <div className="relative aspect-4/3 w-full max-w-[21rem] overflow-hidden rounded-xl border border-white/14 shadow-2xl">
              {/* Checkerboard + Cutout */}
              <div className="story-kv-thumb-alpha absolute inset-0">
                <CdnImage
                  src="/home-capabilities/background-removal-after.webp"
                  alt="Transparent cutout of coral hair dryer"
                  className="h-full w-full object-cover"
                  width={1448}
                  height={1086}
                />
              </div>
              {/* Original Scene sweeping away */}
              <div className="canvas-remix-curtain absolute inset-0 overflow-hidden">
                <CdnImage
                  src="/home-capabilities/background-removal-before.webp"
                  alt="Coral hair dryer in bathroom scene"
                  className="h-full w-full object-cover"
                  width={1448}
                  height={1086}
                />
              </div>
              <div
                aria-hidden="true"
                className="canvas-remix-beam pointer-events-none absolute inset-y-0 z-10 w-[2px] bg-[hsl(var(--marketing-accent-stage-soft))] shadow-[0_0_16px_2px_hsl(var(--marketing-accent-stage))]"
              />
              <span className="absolute bottom-2 left-2 z-20 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] text-zinc-200 backdrop-blur-md">
                {currentTabCopy.beforeLabel}
              </span>
              <span className="absolute right-2 bottom-2 z-20 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] text-[hsl(var(--marketing-accent-stage-soft))] backdrop-blur-md">
                {currentTabCopy.afterLabel}
              </span>
            </div>
          ) : null}

          {/* TAB 2: Expand 1:1 -> 3:2 with animated outer expansion guides */}
          {activeTab === "expand-canvas" ? (
            <div className="relative aspect-3/2 w-full max-w-[24.5rem] overflow-hidden rounded-xl border border-[hsl(var(--marketing-accent-stage))]/55 bg-zinc-900 shadow-2xl">
              <CdnImage
                src="/home-capabilities/outpaint-chair-wide.webp"
                alt="Oxblood lounge chair expanded into a 3:2 gallery interior"
                className="h-full w-full object-cover"
                width={1536}
                height={1024}
              />
              {/* Original 1:1 crop frame indicator pulsing smoothly */}
              <div
                aria-hidden="true"
                className="canvas-expand-frame pointer-events-none absolute inset-y-0 left-1/2 w-[66.66%] -translate-x-1/2 border-x-2 border-dashed border-[hsl(var(--marketing-accent-stage-soft))] bg-transparent"
              >
                <span className="absolute top-1/2 -left-1.5 h-6 w-2.5 -translate-y-1/2 rounded-full bg-[hsl(var(--marketing-accent-stage))] shadow-md" />
                <span className="absolute top-1/2 -right-1.5 h-6 w-2.5 -translate-y-1/2 rounded-full bg-[hsl(var(--marketing-accent-stage))] shadow-md" />
              </div>
              <span className="absolute bottom-2 left-2 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] text-[hsl(var(--marketing-accent-stage-soft))] backdrop-blur-md">
                + 3:2
              </span>
              <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] text-zinc-200 backdrop-blur-md">
                {currentTabCopy.beforeLabel}
              </span>
              <span className="absolute right-2 bottom-2 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] text-[hsl(var(--marketing-accent-stage-soft))] backdrop-blur-md">
                {currentTabCopy.afterLabel}
              </span>
            </div>
          ) : null}

          {/* TAB 3: 4× HD Restore with animated gliding detail loupe */}
          {activeTab === "upscale" ? (
            <div className="relative aspect-4/3 w-full max-w-[21rem] overflow-hidden rounded-xl border border-white/14 bg-zinc-900 shadow-2xl">
              {/* Soft low-res base */}
              <CdnImage
                src="/home-capabilities/upscale-before.webp"
                alt="Low-resolution candle packshot before 4x AI restoration"
                className="h-full w-full object-cover blur-[1.2px]"
                width={384}
                height={288}
              />
              {/* Crisp 4x sweep */}
              <div className="canvas-remix-curtain absolute inset-0 overflow-hidden">
                <CdnImage
                  src="/home-capabilities/upscale-after.webp"
                  alt="Crisp 4x restored candle packshot with glass and label detail"
                  className="h-full w-full object-cover"
                  width={1536}
                  height={1152}
                />
              </div>
              <div
                aria-hidden="true"
                className="canvas-remix-beam pointer-events-none absolute inset-y-0 z-10 w-[2px] bg-[hsl(var(--marketing-accent-stage-soft))] shadow-[0_0_16px_2px_hsl(var(--marketing-accent-stage))]"
              />
              <span className="absolute bottom-2 left-2 z-20 rounded-full bg-black/75 px-2.5 py-0.5 text-[10.5px] tabular-nums text-zinc-300 backdrop-blur-md">
                {currentTabCopy.beforeLabel}
              </span>
              <span className="absolute right-2 bottom-2 z-20 rounded-full bg-black/75 px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-[hsl(var(--marketing-accent-stage-soft))] backdrop-blur-md">
                {currentTabCopy.afterLabel} · 4×
              </span>
            </div>
          ) : null}
        </div>

        {/* Bottom Readout Status + Action Link */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-2.5 text-[11px] tabular-nums text-zinc-400">
          <span className="truncate">{currentTabCopy.readout}</span>
          <a
            href={getLocalizedPublicPath(currentTabCopy.href, locale)}
            className="shrink-0 font-medium text-[hsl(var(--marketing-accent-stage-soft))] transition-opacity hover:opacity-80"
          >
            {currentTabCopy.cta} →
          </a>
        </div>
      </div>
    </CanvasStageFrame>
  );
}
