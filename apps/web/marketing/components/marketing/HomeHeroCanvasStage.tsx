import {
  ArrowsClockwise,
  ArrowUp,
  At,
  Brain,
  CaretDown,
  Cursor,
  Eye,
  ImageSquare,
  Images,
  MapPin,
  PencilSimple,
  SidebarSimple,
} from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { AgentIcon } from "@/components/canvas/agent-icon";
import { CdnImage } from "@/components/common/cdn-image";
import { homeCanvasShowcaseCopy } from "../../data/locales/home-canvas-showcase";
import { homeStudioStoryCopy, homeStudioStoryMedia } from "../../data/locales/home-studio-story";
import type { MarketingLocale } from "../../lib/i18n";
import { SKINCARE_SPLIT_BASE, SKINCARE_SPLIT_LAYERS } from "./HomeCanvasStages";

type Props = {
  locale: MarketingLocale;
};

const BEAT_COUNT = 4;

const REVERSED_SKINCARE_LAYERS = [...SKINCARE_SPLIT_LAYERS].reverse();

const LOOKBOOK_IMAGES = [
  homeStudioStoryMedia.lookProfile,
  homeStudioStoryMedia.lookNeck,
  homeStudioStoryMedia.lookFront,
] as const;

const BEAT_CURSOR_POS = [
  { left: "54%", top: "64%" },
  { left: "44%", top: "52%" },
  { left: "49%", top: "58%" },
  { left: "56%", top: "50%" },
] as const;

export function HomeHeroCanvasStage({ locale }: Props) {
  const showcaseCopy = homeCanvasShowcaseCopy[locale];
  const copy = showcaseCopy.heroStage;
  const storyCopy = homeStudioStoryCopy[locale];
  const [beatIndex, setBeatIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (typeof window !== "undefined") {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    }
    const timer = window.setInterval(() => {
      setBeatIndex((current) => (current + 1) % BEAT_COUNT);
    }, 4800);
    return () => window.clearInterval(timer);
  }, [paused]);

  const activeBeat = copy.beats[beatIndex] ?? copy.beats[0];
  const cursorPos = BEAT_CURSOR_POS[beatIndex] ?? BEAT_CURSOR_POS[0];

  return (
    <div
      className="home-hero-stage-shell relative mx-auto mt-10 w-full max-w-[82rem] md:mt-12"
      data-testid="home-hero-canvas-stage"
    >
      <div className="home-hero-stage-frame relative overflow-hidden rounded-[1.75rem] border border-black/14 bg-[#0a0b0e] text-zinc-100 shadow-[0_36px_100px_-30px_rgba(16,14,10,0.45)]">
        {/* Top Canvas Chrome Bar */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0e1015]/95 px-4 py-3 text-xs backdrop-blur-md sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-white/16" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/16" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/16" />
            </span>
            <span className="h-3.5 w-px bg-white/10" aria-hidden="true" />
            <span className="font-medium text-zinc-100">{copy.boardName}</span>
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              {copy.liveLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-zinc-400">
            <span className="hidden rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-zinc-200 md:inline">
              {activeBeat.statusPill}
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] tabular-nums text-zinc-300">
              {copy.zoomLabel}
            </span>
          </div>
        </div>

        {/* Split Workspace: Left Synchronized Design Agent + Right Infinite Canvas */}
        <div className="grid grid-cols-1 lg:grid-cols-[20.5rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)]">
          {/* LEFT: Synchronized Berryon Agent Panel (mirrors real canvas ChatPanel) */}
          <aside
            aria-label={showcaseCopy.stageUi.agentHeader}
            data-testid="home-hero-agent-panel"
            className="hidden flex-col justify-between border-r border-white/8 bg-[#101218]/98 p-4 lg:flex"
          >
            <div className="space-y-3.5">
              {/* Authentic ChatPanel Header with real Berryon AgentIcon */}
              <div className="flex items-center justify-between border-b border-white/8 pb-3">
                <div className="flex min-w-0 items-center gap-2">
                  <AgentIcon
                    working
                    className="h-5 w-5 shrink-0 [&_[data-agent-mark-layer='circle']]:fill-[#101218]"
                  />
                  <span className="truncate text-xs font-semibold text-zinc-100">
                    {showcaseCopy.stageUi.agentHeader}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="rounded-full border border-white/10 bg-white/4 px-2 py-0.5 text-[10.5px] text-zinc-300">
                    {activeBeat.label}
                  </span>
                  <span aria-hidden="true" className="rounded-lg p-1 text-zinc-500">
                    <SidebarSimple className="size-3.5" />
                  </span>
                </div>
              </div>

              {/* Synchronized User Prompt with @mention chip */}
              <div className="ml-4 rounded-[14px] bg-white/8 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-100">
                <span className="mr-1.5 inline-block rounded-md bg-white/12 px-1.5 py-0.5 text-[11px] font-medium text-zinc-100">
                  {activeBeat.agentMention}
                </span>
                <span>{activeBeat.agentPrompt}</span>
              </div>

              {/* Authentic AgentProcessTrace timeline */}
              <div className="space-y-1.5 px-0.5">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <Brain aria-hidden className="size-3.5 shrink-0 text-zinc-400" />
                  <span>{activeBeat.statusPill}</span>
                </div>
                <ol className="ml-[7px] space-y-1.5 border-l border-white/14 pl-3">
                  {activeBeat.agentSteps.map((step, idx) => (
                    <li key={step} className="flex items-start gap-2 text-[11.5px] text-zinc-400">
                      <span className="mt-0.5 shrink-0 text-zinc-400" aria-hidden="true">
                        {idx === 0 ? <Eye className="size-3.5" /> : null}
                        {idx === 1 ? <ImageSquare className="size-3.5" /> : null}
                        {idx === 2 ? <PencilSimple className="size-3.5" /> : null}
                      </span>
                      <span className="leading-snug text-zinc-300">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Synchronized Agent Response */}
              <div className="rounded-[14px] border border-white/7 bg-white/4 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-200">
                {activeBeat.agentReply}
              </div>
            </div>

            {/* Authentic ChatPanelComposer + ComposerControlRow */}
            <div className="mt-4 rounded-[20px] border border-white/10 bg-[#151822] p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="flex items-center gap-1.5 px-1 pt-0.5 text-[11px] text-zinc-400">
                <span className="inline-flex items-center gap-1 rounded-md bg-white/8 px-1.5 py-0.5 font-medium text-zinc-200">
                  <At aria-hidden className="size-3 text-zinc-400" />
                  <span>{activeBeat.agentMention.replace(/^@/, "")}</span>
                </span>
                <span className="truncate text-zinc-500">{activeBeat.statusPill}</span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1">
                  <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/8 px-2.5 text-[11px] font-medium text-zinc-100">
                    <AgentIcon
                      working={false}
                      className="h-3.5 w-3.5 shrink-0 text-zinc-100 [&_[data-agent-mark-layer='circle']]:fill-[#222633]"
                    />
                    <span>Agent</span>
                    <CaretDown aria-hidden className="size-2.5 text-zinc-400" />
                  </span>
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/7 text-zinc-400"
                  >
                    <At className="size-3.5" weight="bold" />
                  </span>
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/7 text-zinc-400"
                  >
                    <Images className="size-3.5" />
                  </span>
                </div>
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-950"
                >
                  <ArrowUp className="size-3.5" weight="bold" />
                </span>
              </div>
            </div>
          </aside>

          {/* RIGHT: Animated DOM Infinite Canvas Viewport */}
          <div className="home-canvas-dot-grid relative h-[22rem] min-w-0 w-full overflow-hidden sm:h-[27.5rem] lg:h-[31.5rem]">
            {/* Subtle ambient radial glow inside the dark canvas */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_56%_at_50%_46%,hsl(var(--marketing-accent-stage)/0.14),transparent_72%)]"
            />

            {/* BEAT 0: Three-Model Side-by-Side Comparison */}
            <div
              className={`home-hero-beat absolute inset-0 flex items-center justify-center px-4 sm:px-7 ${
                beatIndex === 0 ? "is-active" : ""
              }`}
              aria-hidden={beatIndex !== 0}
            >
              <div className="grid w-full max-w-[48rem] grid-cols-3 gap-2.5 sm:gap-4">
                {[
                  {
                    src: homeStudioStoryMedia.compareBright,
                    pick: storyCopy.comparePicks[0],
                    selected: false,
                  },
                  {
                    src: homeStudioStoryMedia.compareDark,
                    pick: storyCopy.comparePicks[1],
                    selected: true,
                  },
                  {
                    src: homeStudioStoryMedia.compareConcrete,
                    pick: storyCopy.comparePicks[2],
                    selected: false,
                  },
                ].map((item, idx) => (
                  <div
                    key={item.pick.model}
                    className={`rounded-2xl border p-2 transition-all duration-500 sm:p-2.5 ${
                      item.selected
                        ? "scale-[1.03] border-[hsl(var(--marketing-accent-stage))] bg-[#161821] shadow-[0_24px_60px_rgba(0,0,0,0.68),0_0_0_1px_hsl(var(--marketing-accent-stage)/0.45)]"
                        : "border-white/10 bg-[#12141b]/88 opacity-85"
                    }`}
                    style={{ transitionDelay: `${idx * 60}ms` }}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-1 text-[10px] sm:text-[11px]">
                      <span className="truncate font-medium text-zinc-200">{item.pick.model}</span>
                      {"badge" in item.pick ? (
                        <span className="shrink-0 rounded-full bg-[hsl(var(--marketing-accent-stage))] px-2 py-0.5 text-[9.5px] font-medium text-white">
                          {item.pick.badge}
                        </span>
                      ) : null}
                    </div>
                    <div className="aspect-square overflow-hidden rounded-xl bg-zinc-900">
                      <CdnImage
                        src={item.src}
                        alt={`${item.pick.model} — ${item.pick.direction}`}
                        className="h-full w-full object-cover"
                        width={1024}
                        height={1024}
                        loading="eager"
                      />
                    </div>
                    <p className="mt-1.5 truncate text-[10px] text-zinc-400 sm:text-[11px]">
                      {item.pick.direction}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* BEAT 1: Canvas Design Agent -> On-Model Lookbook Series */}
            <div
              className={`home-hero-beat absolute inset-0 flex items-center justify-center px-4 sm:px-7 ${
                beatIndex === 1 ? "is-active" : ""
              }`}
              aria-hidden={beatIndex !== 1}
            >
              <div className="flex w-full max-w-[48rem] items-center justify-center gap-3.5 sm:gap-5">
                {/* Source Hero Node */}
                <div className="hidden w-[9.5rem] shrink-0 rounded-2xl border border-[hsl(var(--marketing-accent-stage))]/55 bg-[#151822]/95 p-2 shadow-2xl sm:block">
                  <div className="aspect-square overflow-hidden rounded-xl bg-zinc-900">
                    <CdnImage
                      src={homeStudioStoryMedia.compareDark}
                      alt="Approved MONO hero product still"
                      className="h-full w-full object-cover"
                      width={512}
                      height={512}
                    />
                  </div>
                  <span className="mt-2 block truncate text-center text-[11px] font-medium text-[hsl(var(--marketing-accent-stage-soft))]">
                    {showcaseCopy.stageUi.agentMention}
                  </span>
                </div>

                {/* Lookbook Series */}
                <div className="grid flex-1 grid-cols-3 gap-2.5 sm:gap-3.5">
                  {storyCopy.lookbookCards.map((card, idx) => (
                    <div
                      key={card.label}
                      className="rounded-2xl border border-white/12 bg-[#141720]/95 p-2 shadow-2xl"
                    >
                      <div className="aspect-3/4 overflow-hidden rounded-xl bg-zinc-900">
                        <CdnImage
                          src={LOOKBOOK_IMAGES[idx] ?? LOOKBOOK_IMAGES[0]}
                          alt={card.alt}
                          className="h-full w-full object-cover"
                          width={768}
                          height={1024}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-1 px-0.5 text-[10.5px] text-zinc-400">
                        <span className="truncate">{card.label}</span>
                        <span className="shrink-0 tabular-nums">{card.tag}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* BEAT 2: Cosmetics Layer Decomposition (cleanly clipped inside rounded card) */}
            <div
              className={`home-hero-beat absolute inset-0 flex items-center justify-center px-4 sm:px-7 ${
                beatIndex === 2 ? "is-active" : ""
              }`}
              aria-hidden={beatIndex !== 2}
            >
              <div className="flex w-full max-w-[46rem] items-center justify-center gap-5 sm:gap-7">
                <div className="skincare-decomp-rig is-exploded relative aspect-square w-[16rem] shrink-0 overflow-hidden rounded-2xl border border-white/14 bg-[#121318] shadow-2xl sm:w-[20.5rem]">
                  <div className="story-kv-thumb-alpha absolute inset-0">
                    <CdnImage
                      src={SKINCARE_SPLIT_BASE}
                      alt=""
                      className="h-full w-full object-cover opacity-25"
                      width={1024}
                      height={1024}
                    />
                  </div>
                  {SKINCARE_SPLIT_LAYERS.map((layer) => {
                    const isHeroJar = layer.id === "shea";
                    return (
                      <div
                        key={layer.id}
                        style={{
                          left: layer.box.left,
                          top: layer.box.top,
                          width: layer.box.width,
                          height: layer.box.height,
                          zIndex: isHeroJar ? 25 : layer.zIndex + 10,
                        }}
                        className={`skincare-layer ${layer.explodeClass} ${
                          isHeroJar ? "is-highlighted" : ""
                        } absolute`}
                      >
                        <CdnImage
                          src={layer.src}
                          alt=""
                          className="h-full w-full object-fill"
                          width={1024}
                          height={1024}
                        />
                        {isHeroJar ? (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -inset-1 rounded-md border border-dashed border-[hsl(var(--marketing-accent-stage-soft))]/85"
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

                <div className="hidden w-[13.5rem] shrink-0 rounded-xl border border-white/10 bg-[#12141a]/95 p-2.5 md:block">
                  <p className="px-1.5 pb-2 text-[11px] font-medium text-zinc-400">
                    {showcaseCopy.stageUi.layersPanelTitle}
                  </p>
                  <ul className="space-y-1">
                    {REVERSED_SKINCARE_LAYERS.map((layer, idx) => (
                      <li
                        key={layer.id}
                        className={`flex items-center gap-2 rounded-lg px-1.5 py-1 text-[11px] ${
                          idx === 0
                            ? "bg-[hsl(var(--marketing-accent-stage))]/18 text-zinc-50"
                            : "text-zinc-300"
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
                        <span className="truncate">{showcaseCopy.stageUi.layersNames[idx]}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* BEAT 3: Direct Canvas Remix & Refine */}
            <div
              className={`home-hero-beat absolute inset-0 flex flex-col items-center justify-center gap-3 px-4 sm:px-7 ${
                beatIndex === 3 ? "is-active" : ""
              }`}
              aria-hidden={beatIndex !== 3}
            >
              <div className="flex flex-wrap items-center justify-center gap-1 rounded-full border border-white/12 bg-[#141720]/96 px-2 py-1 text-[10.5px] shadow-2xl">
                {showcaseCopy.stageUi.remixToolbar.map((label, idx) => (
                  <span
                    key={label}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${
                      idx === 0
                        ? "bg-[hsl(var(--marketing-accent-stage))] text-white"
                        : "text-zinc-300"
                    }`}
                  >
                    {idx === 0 ? <ArrowsClockwise aria-hidden className="size-3" /> : null}
                    {idx === 1 ? <MapPin aria-hidden className="size-3" /> : null}
                    <span>{label}</span>
                  </span>
                ))}
              </div>

              <div className="relative aspect-16/10 w-full max-w-[31rem] overflow-hidden rounded-2xl border-2 border-[hsl(var(--marketing-accent-stage))]/70 bg-zinc-900 shadow-[0_26px_70px_rgba(0,0,0,0.75)]">
                <CdnImage
                  src="/home-capabilities/remix-running-day.webp"
                  alt="Performance running shoe on a sunlit track before Remix"
                  className="h-full w-full object-cover"
                  width={1024}
                  height={1024}
                />
                <div className="canvas-remix-curtain absolute inset-0 overflow-hidden">
                  <CdnImage
                    src="/home-capabilities/remix-running-night.webp"
                    alt="Same running shoe and stride remixed into a blue-hour city street"
                    className="h-full w-full object-cover"
                    width={1024}
                    height={1024}
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="canvas-remix-beam pointer-events-none absolute inset-y-0 z-10 w-[2px] bg-[hsl(var(--marketing-accent-stage-soft))] shadow-[0_0_16px_3px_hsl(var(--marketing-accent-stage))]"
                />
                <span className="absolute bottom-2.5 left-2.5 z-20 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] text-zinc-200 backdrop-blur-md">
                  {showcaseCopy.stageUi.remixBefore}
                </span>
                <span className="absolute right-2.5 bottom-2.5 z-20 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] text-[hsl(var(--marketing-accent-stage-soft))] backdrop-blur-md">
                  {showcaseCopy.stageUi.remixAfter}
                </span>
              </div>
            </div>

            {/* Animated Studio Pointer Cursor */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute z-30 hidden transition-[left,top] duration-700 ease-out md:block"
              style={{ left: cursorPos.left, top: cursorPos.top }}
            >
              <div className="relative">
                <Cursor
                  weight="fill"
                  className="size-5 -rotate-12 text-[hsl(var(--marketing-accent-stage-soft))] drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)]"
                />
                <span className="mt-0.5 ml-3 inline-flex items-center whitespace-nowrap rounded-full bg-[hsl(var(--marketing-accent-stage))] px-2.5 py-0.5 text-[10.5px] font-medium text-white shadow-lg">
                  {activeBeat.cursorTag}
                </span>
              </div>
            </div>

            {/* Mobile-only compact Agent bar (desktop uses the full left Agent panel) */}
            <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex items-center gap-2 rounded-full border border-white/12 bg-[#12141b]/92 px-3.5 py-1.5 text-[11px] text-zinc-300 shadow-xl backdrop-blur-md lg:hidden">
              <AgentIcon
                working
                className="h-4 w-4 shrink-0 [&_[data-agent-mark-layer='circle']]:fill-[#12141b]"
              />
              <span className="truncate">
                <strong className="mr-1 font-medium text-zinc-100">
                  {activeBeat.agentMention}
                </strong>
                {activeBeat.agentPrompt}
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Beat Switcher Bar (strictly clipped per column, zero overflow) */}
        <div className="grid grid-cols-2 border-t border-white/8 bg-[#0e1015] sm:grid-cols-4">
          {copy.beats.map((beat, idx) => {
            const isActive = idx === beatIndex;
            return (
              <button
                key={beat.id}
                type="button"
                onClick={() => {
                  setBeatIndex(idx);
                  setPaused(true);
                }}
                aria-pressed={isActive}
                className={`group relative flex min-w-0 flex-col items-start gap-0.5 overflow-hidden border-r border-white/6 px-4 py-3 text-left transition-colors last:border-r-0 ${
                  isActive ? "bg-white/6" : "hover:bg-white/3"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-[2px] transition-colors ${
                    isActive ? "bg-[hsl(var(--marketing-accent-stage))]" : "bg-transparent"
                  }`}
                />
                <span
                  className={`w-full truncate text-xs font-medium ${
                    isActive ? "text-zinc-100" : "text-zinc-400"
                  }`}
                >
                  {beat.label}
                </span>
                <span className="hidden w-full truncate text-[11px] text-zinc-500 lg:block">
                  {beat.caption}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
