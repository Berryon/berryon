import { AppContentShell } from "@/components/layout/app-content-shell";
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
    <AppContentShell variant="workspace">
      <div className="shrink-0 border-b border-border/70 pb-7">
        <div className="grid gap-7 lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)] lg:items-center">
          <div className="relative h-60 w-full max-w-[420px]">
            <div
              className="absolute left-4 top-8 h-48 w-36 rotate-[-6deg] overflow-hidden rounded-lg bg-muted bg-cover bg-center shadow-[0_18px_44px_rgba(15,23,42,0.18)]"
              style={{ backgroundImage: `url(${heroImages[0]})` }}
              aria-hidden="true"
            />
            <div
              className="absolute left-[6.75rem] top-6 z-10 h-52 w-40 rotate-[2deg] overflow-hidden rounded-lg bg-muted bg-cover bg-center shadow-[0_22px_52px_rgba(15,23,42,0.2)]"
              style={{ backgroundImage: `url(${heroImages[1]})` }}
              aria-hidden="true"
            />
            <div
              className="absolute right-8 top-9 h-48 w-36 rotate-[-4deg] overflow-hidden rounded-lg bg-muted bg-cover bg-center shadow-[0_18px_44px_rgba(15,23,42,0.16)]"
              style={{ backgroundImage: `url(${heroImages[2]})` }}
              aria-hidden="true"
            />
            <div className="absolute bottom-10 left-1/2 z-20 max-w-[250px] -translate-x-1/2 truncate rounded-md border border-border/60 bg-background/80 px-3 py-1.5 text-xs font-medium text-foreground shadow-lg backdrop-blur-md">
              {t(`moodboards.page.hero.caption${heroSetIndex + 1}`)}
            </div>
            <button
              type="button"
              className="absolute bottom-5 right-8 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background/90 text-primary shadow-[0_10px_24px_rgba(15,23,42,0.16)] backdrop-blur-md transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => setHeroSetIndex((current) => (current + 1) % HERO_IMAGE_SETS.length)}
              aria-label={t("moodboards.page.hero.switch")}
            >
              <ArrowClockwiseIcon className="h-4 w-4" />
            </button>
          </div>

          <div className="min-w-0 max-w-3xl">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight text-foreground xl:text-4xl">
              {t("moodboards.page.title")}
            </h1>
            <div className="mt-5 space-y-3 text-base leading-7 text-muted-foreground">
              <p>{t("moodboards.page.hero.body1")}</p>
              <p>{t("moodboards.page.hero.body2")}</p>
            </div>
          </div>
        </div>
      </div>
      <MoodboardLibraryView />
    </AppContentShell>
  );
}
