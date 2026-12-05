import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useCallback, useRef, useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { homeStudioStoryCopy, homeStudioStoryMedia } from "../../data/locales/home-studio-story";
import type { MarketingLocale } from "../../lib/i18n";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

type Props = {
  locale: MarketingLocale;
};

/**
 * The sticky stage tells the first four acts. The fifth act (the launch film) opens the
 * infinite canvas finale, which zooms out from that film to every asset on the board.
 */
export const STUDIO_STAGE_ACT_COUNT = 4;

const COMPARE_IMAGES = [
  homeStudioStoryMedia.compareBright,
  homeStudioStoryMedia.compareDark,
  homeStudioStoryMedia.compareConcrete,
] as const;

const COMPARE_CARD_CLASSES = [
  "story-compare-left",
  "story-compare-center",
  "story-compare-right",
] as const;

const LOOKBOOK_IMAGES = [
  homeStudioStoryMedia.lookProfile,
  homeStudioStoryMedia.lookNeck,
  homeStudioStoryMedia.lookFront,
] as const;

const LOOKBOOK_CARD_CLASSES = ["story-look-1", "story-look-2", "story-look-3"] as const;

/** Bottom-to-top paint order: the empty desk, then each cut-out object as a full-frame PNG. */
const DECOMPOSED_PLANES = [
  { id: "l1", className: "story-kv-l1", src: homeStudioStoryMedia.layerDeskBg, isObject: false },
  { id: "l2", className: "story-kv-l2", src: homeStudioStoryMedia.layerNotebook, isObject: true },
  { id: "l3", className: "story-kv-l3", src: homeStudioStoryMedia.layerEspresso, isObject: true },
  { id: "l4", className: "story-kv-l4", src: homeStudioStoryMedia.layerPlayer, isObject: true },
  { id: "l5", className: "story-kv-l5", src: homeStudioStoryMedia.layerMono, isObject: true },
] as const;

/** Layers panel lists the top layer first, the way design tools do. */
const LAYER_PANEL_PLANES = [...DECOMPOSED_PLANES].reverse();

function actIndexFromProgress(progress: number): number {
  return Math.min(STUDIO_STAGE_ACT_COUNT - 1, Math.floor(progress * STUDIO_STAGE_ACT_COUNT));
}

export function HomeStudioStory({ locale }: Props) {
  const copy = homeStudioStoryCopy[locale];
  const stageActs = copy.acts.slice(0, STUDIO_STAGE_ACT_COUNT);
  const sectionRef = useRef<HTMLElement>(null);
  const activeActRef = useRef(0);
  const [activeAct, setActiveAct] = useState(0);
  const [desktopScrub, setDesktopScrub] = useState(false);

  const jumpToAct = useCallback(
    (index: number) => {
      if (desktopScrub) {
        const chapter = sectionRef.current?.querySelector<HTMLElement>(
          `[data-story-chapter="${index}"]`,
        );
        if (chapter) {
          const rect = chapter.getBoundingClientRect();
          const targetY = window.scrollY + rect.top - Math.round(window.innerHeight * 0.25);
          window.scrollTo({ top: Math.max(0, targetY), behavior: "smooth" });
          return;
        }
      }
      activeActRef.current = index;
      setActiveAct(index);
    },
    [desktopScrub],
  );

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
        setDesktopScrub(true);

        // ── Initial visual states ──
        gsap.set(".story-act-1", { opacity: 1 });
        gsap.set(".story-proto-frame", { x: 0, y: 0, scale: 1, opacity: 1 });
        gsap.set(".story-ref-card", { x: -42, opacity: 0, scale: 0.96 });
        gsap.set(".story-ref-line", { strokeDashoffset: 220, opacity: 0 });
        gsap.set(".story-agent-note", { y: 18, opacity: 0 });

        gsap.set(".story-act-2", { opacity: 0 });
        gsap.set(".story-compare-left", { x: -30, y: 24, opacity: 0 });
        gsap.set(".story-compare-center", { y: 18, opacity: 0, scale: 0.96 });
        gsap.set(".story-compare-right", { x: 30, y: 32, opacity: 0 });
        gsap.set(".story-compare-selection", { opacity: 0 });

        gsap.set(".story-act-3", { opacity: 0 });
        gsap.set(".story-look-1", { y: 28, opacity: 0, scale: 0.96 });
        gsap.set(".story-look-2", { y: 40, opacity: 0, scale: 0.96 });
        gsap.set(".story-look-3", { y: 52, opacity: 0, scale: 0.96 });

        gsap.set(".story-act-4", { opacity: 0 });
        gsap.set(".story-kv-composite", { opacity: 1 });
        gsap.set(".story-kv-plane", { x: 0, y: 0, scale: 1, opacity: 0 });
        gsap.set(".story-kv-panel-row", { x: 14, opacity: 0 });
        gsap.set(".story-kv-panel", { opacity: 0 });

        // Each act's visual settles within ~6% of the track after its chapter becomes active,
        // so the copy on the left never describes a frame that has not arrived yet.
        const tl = gsap.timeline({
          defaults: { ease: "power2.inOut" },
          scrollTrigger: {
            trigger: ".story-flow-track",
            start: "top 24%",
            end: "bottom 76%",
            scrub: 0.65,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              const nextAct = actIndexFromProgress(self.progress);
              if (nextAct !== activeActRef.current) {
                activeActRef.current = nextAct;
                setActiveAct(nextAct);
              }
            },
          },
        });

        // ── ACT 1 (0.00 -> 0.25): prototype glides right, Reference Card connects ──
        tl.to(".story-proto-frame", { x: 112, scale: 0.88, duration: 0.08 }, 0.02)
          .to(".story-ref-card", { x: 0, opacity: 1, scale: 1, duration: 0.08 }, 0.02)
          .to(".story-ref-line", { strokeDashoffset: 0, opacity: 1, duration: 0.06 }, 0.05)
          .to(".story-agent-note", { y: 0, opacity: 1, duration: 0.06 }, 0.07);

        // ── ACT 2 (0.25 -> 0.50): three model renders, the pick is marked, drafts stay legible ──
        tl.to(".story-act-1", { opacity: 0, duration: 0.025 }, 0.23)
          .to(".story-act-2", { opacity: 1, duration: 0.025 }, 0.24)
          .to(".story-compare-left", { x: 0, y: 0, opacity: 1, duration: 0.04 }, 0.245)
          .to(".story-compare-center", { y: 0, opacity: 1, scale: 1, duration: 0.04 }, 0.25)
          .to(".story-compare-right", { x: 0, y: 0, opacity: 1, duration: 0.04 }, 0.255)
          .to(".story-compare-selection", { opacity: 1, duration: 0.03 }, 0.3)
          .to(
            [".story-compare-left", ".story-compare-right"],
            { opacity: 0.62, y: 6, scale: 0.97, duration: 0.04 },
            0.31,
          )
          .to(".story-compare-center", { scale: 1.03, duration: 0.04 }, 0.31);

        // ── ACT 3 (0.50 -> 0.75): subject-locked lookbook portraits ──
        tl.to(".story-act-2", { opacity: 0, duration: 0.025 }, 0.48)
          .to(".story-act-3", { opacity: 1, duration: 0.025 }, 0.49)
          .to(".story-look-1", { y: 0, opacity: 1, scale: 1, duration: 0.04 }, 0.495)
          .to(".story-look-2", { y: -8, opacity: 1, scale: 1, duration: 0.04 }, 0.505)
          .to(".story-look-3", { y: 8, opacity: 1, scale: 1, duration: 0.04 }, 0.515);

        // ── ACT 4 (0.75 -> 1.00): objects lift off the empty desk as separate layers ──
        tl.to(".story-act-3", { opacity: 0, duration: 0.025 }, 0.73)
          .to(".story-act-4", { opacity: 1, duration: 0.025 }, 0.74)
          .to(".story-kv-plane", { opacity: 1, duration: 0.01 }, 0.765)
          .to(".story-kv-composite", { opacity: 0, duration: 0.01 }, 0.77)
          .to(".story-kv-l1", { opacity: 0.32, duration: 0.04 }, 0.775)
          .to(".story-kv-l2", { x: -46, y: -12, scale: 1.05, duration: 0.045 }, 0.775)
          .to(".story-kv-l3", { x: 42, y: -8, scale: 1.05, duration: 0.045 }, 0.78)
          .to(".story-kv-l4", { x: 38, y: -32, scale: 1.05, duration: 0.045 }, 0.785)
          .to(".story-kv-l5", { y: -42, scale: 1.08, duration: 0.045 }, 0.79)
          .to(".story-kv-panel", { opacity: 1, duration: 0.02 }, 0.775)
          .to(".story-kv-panel-row", { x: 0, opacity: 1, duration: 0.03, stagger: 0.008 }, 0.78)
          // Hold the final frame so scroll progress maps 1:1 to timeline time
          .to({}, { duration: 0.1 }, 0.9);

        return () => {
          setDesktopScrub(false);
        };
      });

      return () => mm.revert();
    },
    { scope: sectionRef },
  );

  const currentAct = stageActs[activeAct] ?? stageActs[0];

  return (
    <section
      id="studio-story"
      ref={sectionRef}
      aria-label={copy.sectionLabel}
      data-testid="home-studio-stage"
      data-active-act={currentAct.id}
      className="mx-auto w-full max-w-[88rem] px-4 pt-2 pb-10 md:px-6 lg:pt-4 lg:pb-12"
    >
      {/* Mobile / reduced-motion compact step tabs */}
      <div
        role="tablist"
        aria-label={copy.stepNavLabel}
        className="mb-5 grid grid-cols-4 gap-1 rounded-xl border border-border bg-card p-1 lg:hidden"
      >
        {stageActs.map((act, index) => {
          const selected = activeAct === index;
          return (
            <button
              key={act.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => jumpToAct(index)}
              className={`flex h-9 items-center justify-center rounded-lg font-mono text-xs tabular-nums transition-colors ${
                selected
                  ? "bg-foreground font-medium text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {act.step}
            </button>
          );
        })}
      </div>

      {/* Borderless Sticky Split Layout */}
      <div className="story-flow-track grid items-start gap-8 lg:grid-cols-[minmax(0,0.65fr)_minmax(0,1.35fr)] lg:gap-14">
        {/* LEFT COLUMN: Flowing editorial chapters */}
        <div className="order-2 lg:order-1">
          <p className="hidden font-sans text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground lg:block">
            {copy.eyebrow}
          </p>

          <div className="lg:mt-6">
            {stageActs.map((act, index) => {
              const isCurrent = activeAct === index;
              const visibilityClass = desktopScrub || isCurrent ? "flex" : "hidden lg:flex";
              // The first chapter sits at the top so the opening viewport has no empty rail.
              const alignClass = index === 0 ? "lg:justify-start lg:pt-1" : "lg:justify-center";

              return (
                <article
                  key={act.id}
                  data-story-chapter={index}
                  data-studio-act={act.id}
                  data-active={isCurrent ? "true" : undefined}
                  className={`${visibilityClass} ${alignClass} story-chapter-item flex-col justify-center border-l-2 py-5 pl-6 transition-all duration-300 lg:min-h-[56vh] lg:py-8 ${
                    isCurrent
                      ? "border-[hsl(var(--marketing-accent))] opacity-100"
                      : "border-border opacity-25 hover:opacity-65"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => jumpToAct(index)}
                    className="group text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                  >
                    <span className="inline-flex items-center gap-2 font-sans text-[11px] tracking-[0.12em] text-muted-foreground">
                      <span
                        className={
                          isCurrent
                            ? "font-mono font-semibold text-marketing-accent-strong"
                            : "font-mono"
                        }
                      >
                        {act.step}
                      </span>
                      <span aria-hidden="true">/</span>
                      <span>{act.label}</span>
                    </span>
                    <h2 className="home-display-heading mt-3 text-balance text-2xl leading-[1.24] text-foreground sm:text-[1.7rem]">
                      {act.title}
                    </h2>
                    <p className="mt-3.5 text-[15px] leading-7 text-muted-foreground">{act.body}</p>
                  </button>
                </article>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: sticky studio stage; the artwork is the only loud element */}
        <div className="order-1 lg:sticky lg:top-[112px] lg:order-2">
          <div className="story-stage-surface relative flex flex-col overflow-hidden rounded-[1.5rem] border border-black/15 bg-[#0a0b0d] text-zinc-100">
            {/* Quiet top bar: project name and the current frame, no competing actions */}
            <div className="relative z-30 flex items-center gap-2.5 border-b border-white/8 bg-[#0d0e11] px-5 py-3.5 text-xs">
              <span className="truncate font-medium text-zinc-100">{copy.projectName}</span>
              <span aria-hidden="true" className="hidden text-zinc-600 sm:inline">
                ·
              </span>
              <span className="hidden truncate font-sans text-[11px] text-zinc-400 sm:inline">
                {currentAct.stageCaption}
              </span>
            </div>

            {/* Artwork-First Canvas Viewport */}
            <div className="story-stage-grid relative h-[24rem] w-full overflow-hidden sm:h-[31rem] lg:h-[min(72vh,40rem)]">
              <div
                className={`story-scene-root absolute inset-0 ${desktopScrub ? "is-scrub-mode" : "is-step-mode"}`}
                data-step-index={activeAct}
              >
                {/* ── ACT 1: Plain Prototype + Lighting/Material Reference Card ── */}
                <div className="story-stage-layer story-act-1 absolute inset-0 flex items-center justify-center p-5 sm:p-8">
                  <svg
                    viewBox="0 0 860 560"
                    fill="none"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
                  >
                    <path
                      className="story-ref-line"
                      d="M 280 278 C 314 278, 330 278, 362 278"
                      style={{ stroke: "hsl(var(--marketing-accent-stage))" }}
                      strokeWidth="1.6"
                      strokeDasharray="220"
                      strokeLinecap="round"
                    />
                  </svg>

                  {/* Reference Card */}
                  <div className="story-ref-card absolute top-1/2 left-6 z-20 hidden w-[14.5rem] -translate-y-1/2 rounded-2xl border border-white/11 bg-[#14151a]/95 p-3 shadow-2xl backdrop-blur-md lg:block">
                    <div className="flex items-center justify-between font-sans text-[10.5px] tracking-[0.06em] text-zinc-300">
                      <span>{copy.refCardTitle}</span>
                      <span className="h-1.5 w-1.5 rounded-full bg-[hsl(var(--marketing-accent-stage))]" />
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                      <CdnImage
                        src={homeStudioStoryMedia.refLight}
                        alt={copy.refCardSwatches[0]}
                        className="aspect-4/3 w-full rounded-lg object-cover"
                        decoding="async"
                        loading="lazy"
                        width={600}
                        height={448}
                      />
                      <CdnImage
                        src={homeStudioStoryMedia.refMaterial}
                        alt={copy.refCardSwatches[1]}
                        className="aspect-4/3 w-full rounded-lg object-cover"
                        decoding="async"
                        loading="lazy"
                        width={600}
                        height={448}
                      />
                    </div>
                    <div className="mt-2.5 flex items-center gap-1.5 border-t border-white/8 pt-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#e5e6e8] ring-1 ring-white/25" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#9a9ea4] ring-1 ring-white/25" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#141518] ring-1 ring-white/25" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[hsl(var(--marketing-accent-stage))]" />
                      <span className="ml-auto truncate font-sans text-[10.5px] text-zinc-400">
                        {copy.refCardPalette}
                      </span>
                    </div>
                  </div>

                  {/* Prototype Shot */}
                  <div className="story-proto-frame relative z-10 w-[16.5rem] sm:w-[21rem] lg:w-[26rem]">
                    <div className="overflow-hidden rounded-xl border border-white/12 bg-zinc-900 shadow-[0_28px_70px_rgba(0,0,0,0.6)]">
                      <CdnImage
                        src={homeStudioStoryMedia.prototype}
                        alt="MONO CNC silver aluminum and transparent acoustic over-ear headphone prototype"
                        className="aspect-square w-full object-cover"
                        decoding="async"
                        fetchPriority="high"
                        width={1024}
                        height={1024}
                      />
                    </div>
                    <p className="mt-2.5 flex items-center justify-between font-mono text-[10.5px] text-zinc-400">
                      <span>{copy.rawFileTag}</span>
                      <span>1024 × 1024</span>
                    </p>
                  </div>

                  <div className="story-agent-note absolute inset-x-5 bottom-5 z-20 mx-auto max-w-xl rounded-full border border-white/11 bg-[#121317]/92 px-4 py-2 text-center text-xs text-zinc-300 backdrop-blur-md">
                    {copy.agentInstruction}
                  </div>
                </div>

                {/* ── ACT 2: Three model renders side by side; the pick is ringed ── */}
                <div className="story-stage-layer story-act-2 absolute inset-0 flex items-center justify-center p-5 sm:p-8">
                  <div className="grid w-full max-w-[52rem] grid-cols-3 gap-3 sm:gap-4">
                    {copy.comparePicks.map((pick, idx) => {
                      const cardClass = COMPARE_CARD_CLASSES[idx] ?? COMPARE_CARD_CLASSES[0];
                      const imgSrc = COMPARE_IMAGES[idx] ?? COMPARE_IMAGES[0];
                      const isSelected = idx === 1;

                      return (
                        <div key={pick.model} className={`${cardClass} relative`}>
                          <div className="mb-2 flex items-center justify-between gap-1 text-[11px]">
                            <span className="truncate font-medium text-zinc-200">{pick.model}</span>
                            {"badge" in pick ? (
                              <span className="story-compare-selection shrink-0 rounded-full bg-[hsl(var(--marketing-accent-stage))] px-2 py-0.5 font-sans text-[10.5px] font-medium text-white">
                                {pick.badge}
                              </span>
                            ) : null}
                          </div>
                          <div className="relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-zinc-900 shadow-2xl">
                            <CdnImage
                              src={imgSrc}
                              alt={`${pick.model} — ${pick.direction}`}
                              className="h-full w-full object-cover"
                              decoding="async"
                              loading="lazy"
                              width={1024}
                              height={1024}
                            />
                            {isSelected ? (
                              <div
                                aria-hidden="true"
                                className="story-compare-selection pointer-events-none absolute inset-0 rounded-xl ring-2 ring-[hsl(var(--marketing-accent-stage))] ring-inset"
                              />
                            ) : null}
                          </div>
                          <p className="mt-2 truncate text-[11px] text-zinc-400">
                            {pick.direction}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* ── ACT 3: Editorial Lookbook ── */}
                <div className="story-stage-layer story-act-3 absolute inset-0 flex items-center justify-center p-5 sm:p-8">
                  <div className="grid w-full max-w-[50rem] grid-cols-[1.14fr_1fr_1fr] items-center gap-3 sm:gap-3.5">
                    {copy.lookbookCards.map((card, idx) => (
                      <div
                        key={card.label}
                        className={`${LOOKBOOK_CARD_CLASSES[idx] ?? LOOKBOOK_CARD_CLASSES[0]} relative`}
                      >
                        <div className="aspect-3/4 overflow-hidden rounded-xl border border-white/12 bg-zinc-900 shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
                          <CdnImage
                            src={LOOKBOOK_IMAGES[idx] ?? LOOKBOOK_IMAGES[0]}
                            alt={card.alt}
                            className="h-full w-full object-cover"
                            decoding="async"
                            loading="lazy"
                            width={768}
                            height={1024}
                          />
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-1 font-sans text-[10.5px] text-zinc-400">
                          <span className="truncate">{card.label}</span>
                          <span className={idx === 0 ? "shrink-0" : "shrink-0 font-mono"}>
                            {card.tag}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* ── ACT 4: Objects lift off the empty desk; the layers panel lists each file ── */}
                <div className="story-stage-layer story-act-4 absolute inset-0 flex items-center justify-center gap-6 p-5 sm:p-8">
                  <div className="story-kv-rig relative aspect-video w-full max-w-[34rem]">
                    {/* The original flat render, shown before it splits */}
                    <div className="story-kv-composite absolute inset-0 z-10 overflow-hidden rounded-xl border border-white/14 shadow-[0_28px_70px_rgba(0,0,0,0.65)]">
                      <CdnImage
                        src={homeStudioStoryMedia.layerScene}
                        alt="MONO multi-object studio desk flat-lay before layer decomposition"
                        className="h-full w-full object-cover"
                        decoding="async"
                        loading="lazy"
                        width={1376}
                        height={768}
                      />
                    </div>

                    {/* Empty desk + four full-frame alpha PNGs, pixel-aligned with the render */}
                    {DECOMPOSED_PLANES.map((plane, idx) => (
                      <div
                        key={plane.id}
                        className={`${plane.className} story-kv-plane absolute inset-0 ${
                          plane.isObject
                            ? "story-kv-obj-plane"
                            : "story-kv-desk-plane overflow-hidden rounded-xl"
                        }`}
                      >
                        <CdnImage
                          src={plane.src}
                          alt={copy.layerTags[idx] ?? plane.id}
                          className="h-full w-full object-cover"
                          decoding="async"
                          loading="lazy"
                          width={1376}
                          height={768}
                        />
                      </div>
                    ))}
                  </div>

                  {/* Layers panel */}
                  <div className="story-kv-panel hidden w-[14.5rem] shrink-0 rounded-xl border border-white/10 bg-[#111216] p-2.5 md:block">
                    <p className="px-1 pb-2 font-sans text-[10.5px] uppercase tracking-[0.12em] text-zinc-400">
                      {copy.layerPanelTitle}
                    </p>
                    <ul className="space-y-1">
                      {LAYER_PANEL_PLANES.map((plane, idx) => (
                        <li
                          key={plane.id}
                          className={`story-kv-panel-row flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-[11px] ${
                            idx === 0
                              ? "bg-[hsl(var(--marketing-accent-stage))]/14 text-zinc-50"
                              : "text-zinc-300"
                          }`}
                        >
                          <span
                            className={`story-kv-thumb h-8 w-12 shrink-0 overflow-hidden rounded-[5px] ${
                              plane.isObject ? "story-kv-thumb-alpha" : ""
                            }`}
                          >
                            <CdnImage
                              src={plane.src}
                              alt=""
                              className="h-full w-full object-cover"
                              decoding="async"
                              loading="lazy"
                              width={1376}
                              height={768}
                            />
                          </span>
                          <span className="leading-snug">{copy.layerLegend[idx]}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom hairline progress bar */}
            <div className="grid grid-cols-4 gap-2 border-t border-white/6 bg-[#0d0e11] px-5 py-3">
              {stageActs.map((act, index) => (
                <button
                  key={act.id}
                  type="button"
                  aria-label={`${act.step} ${act.label}`}
                  onClick={() => jumpToAct(index)}
                  className="group py-1 focus-visible:outline-none"
                >
                  <span
                    className={`block h-[2px] w-full rounded-full transition-colors ${
                      index <= activeAct
                        ? "bg-[hsl(var(--marketing-accent-stage))]"
                        : "bg-white/14 group-hover:bg-white/30"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
