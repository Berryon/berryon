import { ArrowRight } from "@phosphor-icons/react";
import { motion } from "framer-motion";
import { getLocalizedPublicPath } from "@/lib/public-locale";
import {
  homeCanvasShowcaseCopy,
  type ShowcaseRowId,
} from "../../data/locales/home-canvas-showcase";
import type { MarketingLocale } from "../../lib/i18n";
import {
  CanvasAgentStage,
  LayerDecomposeStage,
  MultiModelCompareStage,
  ReferenceLockStage,
  RefineToolsStage,
  RemixAnnotateStage,
} from "./HomeCanvasStages";
import { ShaderAtmosphere } from "./ShaderAtmosphere";

type Props = {
  locale: MarketingLocale;
};

const STUDIO_ACT_ROW_IDS = new Set<ShowcaseRowId>(["direction", "compare", "lookbook", "layers"]);

const CAPABILITY_TEST_IDS: Partial<Record<ShowcaseRowId, string>> = {
  compare: "home-capability-compare",
  remix: "home-capability-remix",
};

function renderStage(
  id: ShowcaseRowId,
  locale: MarketingLocale,
  copy: (typeof homeCanvasShowcaseCopy)[MarketingLocale],
) {
  switch (id) {
    case "direction":
      return <ReferenceLockStage locale={locale} copy={copy} />;
    case "compare":
      return <MultiModelCompareStage locale={locale} copy={copy} />;
    case "lookbook":
      return <CanvasAgentStage locale={locale} copy={copy} />;
    case "remix":
      return <RemixAnnotateStage locale={locale} copy={copy} />;
    case "layers":
      return <LayerDecomposeStage locale={locale} copy={copy} />;
    case "refine":
      return <RefineToolsStage locale={locale} copy={copy} />;
  }
}

export function HomeCanvasShowcase({ locale }: Props) {
  const copy = homeCanvasShowcaseCopy[locale];

  return (
    <section
      id="studio-story"
      aria-labelledby="canvas-showcase-heading"
      data-testid="home-studio-stage"
      className="home-cinema-band relative mx-auto my-6 w-full overflow-hidden bg-[#07080b] py-16 text-zinc-100 sm:my-8 md:py-24 lg:py-28"
    >
      {/* Flowing deep obsidian + amber + slate WebGL shader aura */}
      <ShaderAtmosphere variant="cinema-dark" className="opacity-75" />

      {/* Soft top/bottom vignette edges so the band breathes cleanly */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#07080b] to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#07080b] to-transparent"
      />

      <div className="relative z-10 mx-auto w-full max-w-[84rem] px-4 md:px-6 lg:px-8">
        {/* Centered Section Header */}
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-medium text-[hsl(var(--marketing-accent-stage-soft))]">
            {copy.sectionEyebrow}
          </p>
          <h2
            id="canvas-showcase-heading"
            className="home-display-heading mt-4 text-balance text-3xl leading-[1.12] text-white sm:text-5xl lg:text-[3.35rem]"
          >
            {copy.sectionTitle}
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-7 text-zinc-400 md:text-lg">
            {copy.sectionSubtitle}
          </p>
        </div>

        {/* 6 Alternating Left/Right DOM-Animated Image-Design Canvas Rows */}
        <div className="mt-14 space-y-16 md:mt-20 md:space-y-24 lg:space-y-28">
          {copy.rows.map((row, index) => {
            const visualFirst = index % 2 === 0;
            const isStudioAct = STUDIO_ACT_ROW_IDS.has(row.id);
            const capabilityTestId = CAPABILITY_TEST_IDS[row.id];

            return (
              <motion.article
                key={row.id}
                id={row.id}
                data-canvas-showcase={row.id}
                data-studio-act={isStudioAct ? row.id : undefined}
                data-testid={capabilityTestId}
                initial={{ y: 18 }}
                whileInView={{ y: 0 }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                className="grid items-center gap-8 lg:grid-cols-5 lg:gap-14"
              >
                {/* DOM-Animated Canvas Visual (3 of 5 columns) */}
                <div
                  className={`min-w-0 lg:col-span-3 ${visualFirst ? "lg:order-1" : "lg:order-2"}`}
                >
                  {renderStage(row.id, locale, copy)}
                </div>

                {/* Concise Feature Copy (2 of 5 columns) */}
                <div
                  className={`flex min-w-0 flex-col items-start lg:col-span-2 ${
                    visualFirst ? "lg:order-2 lg:pl-2" : "lg:order-1 lg:pr-2"
                  }`}
                >
                  <span className="text-[13px] font-medium text-[hsl(var(--marketing-accent-stage-soft))]">
                    {row.eyebrow}
                  </span>

                  <h3 className="home-display-heading mt-3.5 text-balance text-2xl leading-[1.2] text-white sm:text-3xl lg:text-[2.05rem]">
                    {row.title}
                  </h3>

                  <p className="mt-4 text-[15px] leading-7 text-zinc-400 sm:text-base sm:leading-7">
                    {row.body}
                  </p>

                  <a
                    href={getLocalizedPublicPath(row.href, locale)}
                    className="group/link mt-6 inline-flex items-center gap-2 text-sm font-medium text-[hsl(var(--marketing-accent-stage-soft))] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--marketing-accent-stage))]"
                  >
                    <span>{row.cta}</span>
                    <ArrowRight
                      aria-hidden
                      className="size-4 transition-transform duration-200 group-hover/link:translate-x-1"
                    />
                  </a>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
