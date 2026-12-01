import { ArrowRightIcon } from "@phosphor-icons/react";
import { useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { getDocumentLanguage } from "@/lib/public-locale";
import { homeSkills } from "./home-skills";

const fourColumnQuery = "(min-width: 64rem)";
const publicCardSizes =
  "(min-width: 64rem) min(264px, calc(25vw - 24px)), (min-width: 40rem) calc(50vw - 32px), calc(50vw - 26px)";

// AppFrame adds horizontal padding and a collapsible desktop rail.
const appCardSizes =
  "(min-width: 64rem) min(262px, calc(25vw - 58px)), (min-width: 40rem) calc(50vw - 50px), calc(50vw - 40px)";
const comparisonSizes =
  "(min-width: 67.5rem) 476px, (min-width: 40rem) calc(50vw - 80px), calc(100vw - 72px)";

function subscribeToGridColumns(onChange: () => void) {
  const media = window.matchMedia(fourColumnQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function HomeSkillsSection({
  isAuthenticated,
  selectedSkillId,
  onSelect,
}: {
  isAuthenticated: boolean;
  selectedSkillId: string | null;
  onSelect: (skill: { skillId: string; title: string }) => void;
}) {
  const { t, i18n } = useTranslation("projects");
  const { t: canvasT } = useTranslation("canvas");
  const [preview, setPreview] = useState<(typeof homeSkills)[number] | null>(null);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const appliedRef = useRef(false);
  const locale = getDocumentLanguage(
    useLocation().pathname,
    i18n.resolvedLanguage ?? i18n.language,
  );
  const fourColumns = useSyncExternalStore(
    subscribeToGridColumns,
    () => window.matchMedia(fourColumnQuery).matches,
    () => false,
  );
  const skillCardSizes = isAuthenticated ? appCardSizes : publicCardSizes;
  const previewId = preview?.route.slice(1);
  const applyStyle = (style: (typeof homeSkills)[number]) => {
    appliedRef.current = true;
    setOpen(false);
    onSelect({ skillId: style.route.slice(1), title: style.copy[locale][0] });
  };

  return (
    <section className="w-full" aria-labelledby="skills-title">
      <div className="mb-3 sm:flex sm:items-baseline sm:gap-3">
        <h2 id="skills-title" className="text-xl font-semibold tracking-tight">
          {t("home.skills.title")}
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground sm:mt-0">
          {t("home.skills.description")}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {homeSkills.map((style, index) => {
          const [title] = style.copy[locale];
          const skillId = style.route.slice(1);
          const firstRow = index < (fourColumns ? 4 : 2);
          const selected = skillId === selectedSkillId;
          return (
            <div
              key={skillId}
              className={`group relative aspect-square overflow-hidden rounded-xl border bg-card ${selected ? "border-primary" : "border-border"}`}
            >
              <button
                type="button"
                aria-label={t("home.skills.previewLabel", { title })}
                aria-haspopup="dialog"
                onClick={(event) => {
                  triggerRef.current = event.currentTarget;
                  appliedRef.current = false;
                  setPreview(style);
                  setOpen(true);
                }}
                className="absolute inset-0 w-full text-left outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <OptimizedCdnImage
                  preset="previewSmall"
                  largerPreset="previewCard"
                  sizes={firstRow ? skillCardSizes : `auto, ${skillCardSizes}`}
                  src={style.afterSrc}
                  alt={title}
                  loading={firstRow ? "eager" : "lazy"}
                  fetchPriority={firstRow ? "high" : undefined}
                  decoding="async"
                  className={`h-full w-full ${"requiresPhoto" in style ? "object-contain" : "object-cover"}`}
                  style={{ objectPosition: style.position }}
                  width={600}
                  height={600}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-background/95 via-background/68 to-transparent px-2.5 pb-2.5 pt-8">
                  <h3 className="mr-16 line-clamp-2 text-sm font-medium leading-5 text-foreground">
                    {title}
                  </h3>
                </div>
              </button>
              <button
                type="button"
                aria-label={t("home.skills.useLabel", { title })}
                aria-pressed={selected}
                onClick={() => applyStyle(style)}
                className="pointer-events-none absolute right-2 bottom-2 rounded-lg border border-foreground/30 bg-background/65 px-3 py-1.5 text-xs text-foreground opacity-0 backdrop-blur-sm transition-opacity hover:bg-background/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 motion-reduce:transition-none [@media(hover:none)]:hidden"
              >
                {t("home.skills.use")}
              </button>
            </div>
          );
        })}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[1080px] gap-0 overflow-y-auto p-5 sm:p-8"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!appliedRef.current) triggerRef.current?.focus({ preventScroll: true });
          }}
        >
          {preview && (
            <>
              <div className="mb-6 pr-8">
                <DialogTitle className="text-2xl font-semibold">
                  {preview.copy[locale][0]}
                </DialogTitle>
                <DialogDescription className="mt-3 leading-relaxed">
                  {canvasT(`agent.skills.${previewId}Description`, {
                    defaultValue: preview.copy[locale][1],
                  })}
                </DialogDescription>
              </div>
              <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_64px_minmax(0,1fr)] sm:gap-0">
                <figure className="min-w-0">
                  <figcaption className="mb-3 text-sm text-foreground">
                    {canvasT("chat.skills.originalLabel")}
                  </figcaption>
                  <OptimizedCdnImage
                    preset="previewCard"
                    largerPreset="previewLarge"
                    sizes={comparisonSizes}
                    key={preview.beforeSrc}
                    src={preview.beforeSrc}
                    alt={canvasT("chat.skills.originalLabel")}
                    className="h-60 w-full rounded-xl bg-background object-contain sm:h-[360px]"
                  />
                </figure>
                <div className="flex h-10 items-center justify-center sm:h-auto sm:pt-8">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 100 110"
                    className="h-14 w-14 rotate-90 text-primary sm:h-24 sm:w-16 sm:rotate-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M9 77 C26.12 47.55 40.07 39.03 81.80 44.92 M7 75.59 C25.88 47.67 45.76 37.74 85.38 45.22" />
                    <path d="M65.55 24.07 C71.36 27.69 72.92 33.02 88.80 43.64 M64.53 27.14 C72.26 32.54 77.89 35.15 87.04 40.90 M84.95 41.62 C84.58 45.22 81.18 45.01 69.97 57.01 M87.35 41.39 C79.06 48.10 72.36 54.36 68.97 57.16" />
                  </svg>
                </div>
                <figure className="min-w-0">
                  <figcaption className="mb-3 text-sm text-foreground">
                    {canvasT("chat.skills.resultLabel")}
                  </figcaption>
                  <OptimizedCdnImage
                    preset="previewCard"
                    largerPreset="previewLarge"
                    sizes={comparisonSizes}
                    key={preview.afterSrc}
                    src={preview.afterSrc}
                    alt={canvasT("chat.skills.resultLabel")}
                    className="h-60 w-full rounded-xl bg-background object-contain sm:h-[360px]"
                  />
                </figure>
              </div>
              <div className="sticky -bottom-5 mt-6 flex items-center justify-between gap-4 border-t border-border bg-dialog py-4 sm:static sm:mt-7 sm:pt-6 sm:pb-0">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t(
                    "requiresPhoto" in preview
                      ? "home.skills.requiredPhoto"
                      : "home.skills.optionalReference",
                  )}
                </p>
                <Button className="shrink-0 gap-2 rounded-lg" onClick={() => applyStyle(preview)}>
                  {canvasT("chat.skills.useSkill")}
                  <ArrowRightIcon className="size-4" />
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
