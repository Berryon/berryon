import { MoodboardLibraryView } from "@/components/moodboards/moodboard-library-view";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

const HERO_IMAGE_SETS = [
  [
    "https://cdn.cosmos.so/21021f9c-38ea-4c93-b92c-25ed3acb0e36?format=webp",
    "https://cdn.cosmos.so/02c97852-80dd-4e46-ba6d-316f5ecf4b94?format=webp",
    "https://cdn.cosmos.so/2fd26083-7cbc-4744-bf32-c121e4a38d39?format=webp",
  ],
  [
    "https://cdn.cosmos.so/eea2ae42-a3a5-4916-bcf2-d2d7fcc3e18f?format=webp",
    "https://cdn.cosmos.so/aef82ed0-d0df-4d7a-a4f3-8607574670b2?format=webp",
    "https://cdn.cosmos.so/9568cf02-58ce-4469-9538-c4030f1e70e0?format=webp",
  ],
] as const;

export function MoodboardsPage() {
  const { t } = useTranslation("assets");
  const [heroSetIndex, setHeroSetIndex] = useState(0);
  const heroImages = HERO_IMAGE_SETS[heroSetIndex] ?? HERO_IMAGE_SETS[0];

  return (
    <section className="flex h-[calc(100vh-104px)] min-h-[640px] w-full flex-col overflow-hidden">
      <div className="grid shrink-0 gap-8 border-b border-border/70 pb-7 md:grid-cols-[minmax(300px,460px)_1fr] md:items-center">
        <div className="relative h-64 w-full max-w-[460px]">
          <div
            className="absolute left-3 top-7 h-52 w-40 rotate-[-6deg] overflow-hidden rounded-lg bg-muted bg-cover bg-center shadow-[0_22px_50px_rgba(15,23,42,0.18)]"
            style={{ backgroundImage: `url(${heroImages[0]})` }}
            aria-hidden="true"
          />
          <div
            className="absolute left-[7.5rem] top-6 z-10 h-56 w-44 rotate-[2deg] overflow-hidden rounded-lg bg-muted bg-cover bg-center shadow-[0_24px_56px_rgba(15,23,42,0.2)]"
            style={{ backgroundImage: `url(${heroImages[1]})` }}
            aria-hidden="true"
          />
          <div
            className="absolute right-4 top-8 h-52 w-40 rotate-[-4deg] overflow-hidden rounded-lg bg-muted bg-cover bg-center shadow-[0_22px_50px_rgba(15,23,42,0.16)]"
            style={{ backgroundImage: `url(${heroImages[2]})` }}
            aria-hidden="true"
          />
          <div className="absolute bottom-11 left-[9.5rem] z-20 rounded-md bg-foreground/78 px-3 py-1.5 text-xs font-medium text-background shadow-lg">
            {t(`moodboards.page.hero.caption${heroSetIndex + 1}`)}
          </div>
          <button
            type="button"
            className="absolute bottom-5 right-3 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background text-primary shadow-[0_12px_28px_rgba(15,23,42,0.16)] transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => setHeroSetIndex((current) => (current + 1) % HERO_IMAGE_SETS.length)}
            aria-label={t("moodboards.page.hero.switch")}
          >
            <ArrowClockwiseIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="max-w-3xl">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-foreground md:text-4xl">
            {t("moodboards.page.title")}
          </h1>
          <div className="mt-5 space-y-3 text-base leading-7 text-muted-foreground">
            <p>{t("moodboards.page.hero.body1")}</p>
            <p>{t("moodboards.page.hero.body2")}</p>
          </div>
        </div>
      </div>
      <MoodboardLibraryView />
    </section>
  );
}
