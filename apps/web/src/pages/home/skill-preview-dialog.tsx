import { CaretLeft, CaretRight, GameController } from "@phosphor-icons/react";
import { type AgentSkillCatalogEntry, formatCostUsd } from "@repo/shared";
import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { ExamplePager } from "@/components/common/example-pager";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AppLanguage } from "@/i18n/config";
import { useBillingEnabled } from "@/lib/billing-display";
import { skillPreviewMedia } from "@/lib/skill-preview-media";
import { cn } from "@/lib/utils";
import { posterStyles } from "@/site/data/poster-styles";
import { getToolPageExampleSection } from "@/site/data/tool-page-examples";
import { homeSkills } from "./home-skills";

const DEFAULT_COMPARE_SPLIT = 35;

export type SkillPreviewSample =
  | {
      kind: "pair";
      key: string;
      beforeSrc: string;
      afterSrc: string;
      alt: string;
      thumbSrc: string;
      position?: string;
      fit: "cover" | "contain";
    }
  | {
      kind: "single";
      key: string;
      src: string;
      alt: string;
      thumbSrc: string;
      caption?: string;
      position?: string;
      fit: "cover" | "contain";
    };

export function resolveStyleSamples(
  styleId: string,
  locale: AppLanguage,
): SkillPreviewSample[] | undefined {
  const style = homeSkills.find((item) => item.route === `/${styleId}`);
  if (style) {
    const primary: SkillPreviewSample = {
      kind: "pair",
      key: "primary",
      beforeSrc: style.beforeSrc,
      afterSrc: style.afterSrc,
      alt: style.copy[locale][0],
      thumbSrc: style.afterSrc,
      position: style.position,
      fit: "contain",
    };
    const extraSection = getToolPageExampleSection(styleId, locale);
    const extras: SkillPreviewSample[] = [];
    const alternateSrc = posterStyles.find((item) => item.id === styleId)?.alternateSrc;
    if (alternateSrc) {
      extras.push({
        kind: "single",
        key: alternateSrc,
        src: alternateSrc,
        alt: style.copy[locale][0],
        thumbSrc: alternateSrc,
        fit: "contain",
      });
    }
    for (const example of extraSection?.examples ?? []) {
      if (!example.beforeSrc || !example.afterSrc) continue;
      if (example.afterSrc === style.afterSrc) continue;
      extras.push({
        kind: "pair",
        key: example.afterSrc,
        beforeSrc: example.beforeSrc,
        afterSrc: example.afterSrc,
        alt: example.afterAlt || example.title,
        thumbSrc: example.afterSrc,
        fit: "contain",
      });
    }
    return [primary, ...extras];
  }
  return undefined;
}

export function resolveSkillPreviewSamples(
  skill: AgentSkillCatalogEntry,
  locale: AppLanguage,
): SkillPreviewSample[] {
  const styleSamples = resolveStyleSamples(skill.id, locale);
  if (styleSamples) return styleSamples;

  return skillPreviewMedia(skill).map((sample) => ({
    kind: "single",
    key: sample.assetKey,
    src: sample.src,
    alt: sample.alt[locale],
    thumbSrc: sample.src,
    caption: sample.alt[locale],
    position: sample.focalPoint?.map((n) => `${n * 100}%`).join(" "),
    fit: "contain",
  }));
}

export function formatSkillRequirements(
  skill: AgentSkillCatalogEntry,
  locale: AppLanguage,
  t: TFunction<"projects">,
): string {
  if (
    skill.category === "style" &&
    skill.inputs.length === 1 &&
    skill.inputs[0]?.kind === "image"
  ) {
    const role = skill.inputs[0];
    if (role.min === 0) return t("home.catalog.preview.optionalPhoto");
    if (role.min === 1 && role.max === 1) return t("home.catalog.preview.requiredPhoto");
  }

  const parts = skill.inputs.map((role) => {
    const label = role.label[locale];
    if (role.min === 0) {
      return t("home.catalog.preview.optionalItem", { label });
    }
    if (role.min > 1) {
      return `${label} × ${role.min}`;
    }
    return label;
  });

  if (parts.length === 0) {
    return t("home.catalog.preview.optionalPhoto");
  }
  return parts.join(" · ");
}

function CompareStage({ sample }: { sample: Extract<SkillPreviewSample, { kind: "pair" }> }) {
  const { t } = useTranslation("projects");
  const [split, setSplit] = useState(DEFAULT_COMPARE_SPLIT);
  const [loadedKey, setLoadedKey] = useState<{ key: string; before: boolean; after: boolean }>({
    key: sample.key,
    before: false,
    after: false,
  });
  const beforeLoaded = loadedKey.key === sample.key && loadedKey.before;
  const afterLoaded = loadedKey.key === sample.key && loadedKey.after;
  const ready = beforeLoaded && afterLoaded;

  const markLoaded = (side: "before" | "after") => {
    setLoadedKey((previous) => {
      const base =
        previous.key === sample.key ? previous : { key: sample.key, before: false, after: false };
      return { ...base, [side]: true };
    });
  };

  return (
    <div
      data-skill-preview-stage
      className="relative aspect-[4/3] w-full select-none overflow-hidden bg-background md:aspect-auto md:h-full"
    >
      {!ready ? (
        <div
          aria-hidden={true}
          data-skill-stage-skeleton
          className="absolute inset-0 animate-pulse bg-muted"
        />
      ) : null}

      <CdnImage
        key={`after-${sample.afterSrc}`}
        ref={(node) => {
          if (node?.complete && node.naturalWidth > 0 && !afterLoaded) {
            markLoaded("after");
          }
        }}
        src={sample.afterSrc}
        alt={sample.alt}
        loading="eager"
        decoding="async"
        onLoad={() => markLoaded("after")}
        onError={() => markLoaded("after")}
        className={cn(
          "absolute inset-0 h-full w-full object-contain object-center transition-opacity duration-200",
          afterLoaded ? "opacity-100" : "opacity-0",
        )}
      />

      <div
        className="pointer-events-none absolute inset-0 overflow-hidden bg-background"
        style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
      >
        <CdnImage
          key={`before-${sample.beforeSrc}`}
          ref={(node) => {
            if (node?.complete && node.naturalWidth > 0 && !beforeLoaded) {
              markLoaded("before");
            }
          }}
          src={sample.beforeSrc}
          alt=""
          aria-hidden={true}
          loading="eager"
          decoding="async"
          onLoad={() => markLoaded("before")}
          onError={() => markLoaded("before")}
          className={cn(
            "h-full w-full object-contain object-center transition-opacity duration-200",
            beforeLoaded ? "opacity-100" : "opacity-0",
          )}
        />
      </div>

      <span
        className={cn(
          "pointer-events-none absolute left-3 top-3 z-10 rounded-full border border-border/60 bg-background/75 px-2.5 py-0.5 text-[11px] font-medium text-foreground transition-opacity",
          split < 14 ? "opacity-35" : "opacity-100",
        )}
      >
        {t("home.catalog.preview.beforeTag")}
      </span>
      <span
        className={cn(
          "pointer-events-none absolute right-3 top-3 z-10 rounded-full border border-border/60 bg-background/75 px-2.5 py-0.5 text-[11px] font-medium text-foreground transition-opacity",
          split > 86 ? "opacity-35" : "opacity-100",
        )}
      >
        {t("home.catalog.preview.afterTag")}
      </span>

      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={split}
        onChange={(event) => setSplit(Number(event.currentTarget.value))}
        aria-label={t("home.catalog.preview.sliderLabel")}
        aria-valuetext={t("home.catalog.preview.sliderValueText", {
          before: split,
          after: 100 - split,
        })}
        data-skill-compare-slider
        className="peer absolute inset-0 z-20 h-full w-full cursor-ew-resize opacity-0"
        style={{ touchAction: "pan-y" }}
      />

      <div
        aria-hidden={true}
        data-skill-compare-handle
        className="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-foreground/90 shadow-xs"
        style={{ left: `${split}%` }}
      />
      <div
        aria-hidden={true}
        className="pointer-events-none absolute top-1/2 z-10 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-foreground/75 bg-background/85 text-foreground shadow-md peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background"
        style={{ left: `clamp(18px, ${split}%, calc(100% - 18px))` }}
      >
        <CaretLeft size={10} weight="bold" />
        <CaretRight size={10} weight="bold" />
      </div>
    </div>
  );
}

function SingleSampleStage({
  sample,
}: {
  sample: Extract<SkillPreviewSample, { kind: "single" }>;
}) {
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loaded = loadedKey === sample.key;

  return (
    <div
      data-skill-preview-stage
      className="relative aspect-[4/3] w-full overflow-hidden bg-background md:aspect-auto md:h-full"
    >
      {!loaded ? (
        <div
          aria-hidden={true}
          data-skill-stage-skeleton
          className="absolute inset-0 animate-pulse bg-muted"
        />
      ) : null}
      <CdnImage
        key={sample.src}
        src={sample.src}
        alt={sample.alt}
        loading="eager"
        decoding="async"
        onLoad={() => setLoadedKey(sample.key)}
        onError={() => setLoadedKey(sample.key)}
        className={cn(
          "absolute inset-0 h-full w-full object-contain object-center transition-opacity duration-200",
          loaded ? "opacity-100" : "opacity-0",
        )}
      />
      {sample.caption ? (
        <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full border border-border/60 bg-background/75 px-2.5 py-0.5 text-[11px] font-medium text-foreground">
          {sample.caption}
        </span>
      ) : null}
    </div>
  );
}

export function SkillSampleStage({
  samples,
  index,
  onIndexChange,
}: {
  samples: readonly SkillPreviewSample[];
  index: number;
  onIndexChange: (index: number) => void;
}) {
  const { t } = useTranslation("projects");
  const sample = samples[index] ?? samples[0];

  if (!sample) {
    return (
      <div
        data-skill-preview-stage
        className="flex aspect-[4/3] w-full items-center justify-center bg-muted/40 md:aspect-auto md:h-full"
      >
        <GameController aria-hidden={true} className="size-12 text-muted-foreground" />
      </div>
    );
  }

  return (
    <ExamplePager
      index={index}
      count={samples.length}
      onIndexChange={onIndexChange}
      previousLabel={t("home.catalog.preview.previousSample")}
      nextLabel={t("home.catalog.preview.nextSample")}
      className="overflow-hidden md:h-full"
    >
      <div
        key={sample.key}
        className="duration-200 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-right-4 md:h-full"
      >
        {sample.kind === "pair" ? (
          <CompareStage sample={sample} />
        ) : (
          <SingleSampleStage sample={sample} />
        )}
      </div>
    </ExamplePager>
  );
}

function SkillPreviewBody({
  skill,
  title,
  locale,
  estimatedMicroUsd,
  onUse,
}: {
  skill: AgentSkillCatalogEntry;
  title: string;
  locale: AppLanguage;
  estimatedMicroUsd?: number;
  onUse: (skill: AgentSkillCatalogEntry, title: string) => void;
}) {
  const { t } = useTranslation("projects");
  const billingEnabled = useBillingEnabled();
  const [sampleIndex, setSampleIndex] = useState(0);

  const samples = resolveSkillPreviewSamples(skill, locale);
  const outputCount = skill.slots.reduce((total, slot) => total + slot.count, 0);
  const requirements = formatSkillRequirements(skill, locale, t);
  const localizedStyleDesc = homeSkills.find((item) => item.route === `/${skill.id}`)?.copy[
    locale
  ][1];
  const description = t(`canvas:agent.skills.${skill.id}Description`, {
    defaultValue: localizedStyleDesc ?? skill.description,
  });

  return (
    <div className="grid max-h-[88dvh] overflow-y-auto md:h-[min(640px,84dvh)] md:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)] md:overflow-hidden">
      <div className="min-w-0 bg-background md:h-full">
        <SkillSampleStage samples={samples} index={sampleIndex} onIndexChange={setSampleIndex} />
      </div>

      <div className="flex min-w-0 flex-col gap-3.5 border-t border-border/60 p-5 md:border-l md:border-t-0">
        <div className="space-y-1.5 pr-7">
          <DialogTitle className="text-[17px] font-semibold leading-snug tracking-tight">
            {title}
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed text-muted-foreground">
            {description}
          </DialogDescription>
        </div>

        <dl className="space-y-2 rounded-xl border border-border/60 bg-secondary/35 px-3.5 py-2.5 text-xs">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="shrink-0 text-muted-foreground">
              {t("home.catalog.preview.youProvide")}
            </dt>
            <dd className="text-right font-medium text-foreground">{requirements}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="shrink-0 text-muted-foreground">{t("home.catalog.preview.youGet")}</dt>
            <dd className="text-right font-medium text-foreground tabular-nums">
              {t("home.catalog.preview.resultCount", { count: outputCount })}
            </dd>
          </div>
          {billingEnabled && estimatedMicroUsd !== undefined ? (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="shrink-0 text-muted-foreground">
                {t("home.catalog.preview.estimatedCost")}
              </dt>
              <dd className="text-right font-medium text-foreground tabular-nums">
                {formatCostUsd(estimatedMicroUsd)}
              </dd>
            </div>
          ) : null}
        </dl>

        {samples.length > 1 ? (
          <fieldset
            aria-label={t("home.catalog.preview.samplesLabel")}
            className="flex flex-wrap gap-1.5 border-0 p-0"
          >
            {samples.map((sample, index) => {
              const isSelected = index === sampleIndex;
              return (
                <button
                  key={sample.key}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={t("home.catalog.preview.sampleLabel", { index: index + 1 })}
                  onClick={() => setSampleIndex(index)}
                  className={cn(
                    "h-8 w-12 overflow-hidden rounded-[6px] border bg-muted transition-all focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                    isSelected
                      ? "border-primary ring-2 ring-primary/80"
                      : "border-border/70 opacity-75 hover:opacity-100",
                  )}
                >
                  <CdnImage
                    src={sample.thumbSrc}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </button>
              );
            })}
          </fieldset>
        ) : null}

        <div className="mt-auto flex items-center gap-2 pt-2">
          <Button
            type="button"
            data-skill-preview-use
            className="h-10 flex-1 rounded-xl font-semibold"
            onClick={() => onUse(skill, title)}
          >
            {t("home.catalog.preview.useSkill")}
          </Button>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="h-10 rounded-xl px-4">
              {t("home.catalog.preview.close")}
            </Button>
          </DialogClose>
        </div>
      </div>
    </div>
  );
}

export function SkillPreviewDialog({
  skill,
  title,
  locale,
  estimatedMicroUsd,
  onOpenChange,
  onUse,
  onRestoreFocus,
}: {
  skill: AgentSkillCatalogEntry | null;
  title: string;
  locale: AppLanguage;
  estimatedMicroUsd?: number;
  onOpenChange: (open: boolean) => void;
  onUse: (skill: AgentSkillCatalogEntry, title: string) => void;
  onRestoreFocus: () => void;
}) {
  const { t } = useTranslation("projects");

  return (
    <Dialog open={Boolean(skill)} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={t("home.catalog.preview.close")}
        data-skill-preview-dialog
        className="max-h-[88dvh] w-[calc(100%-2rem)] max-w-[1000px] gap-0 overflow-hidden rounded-2xl border-border/80 bg-dialog p-0 sm:max-w-[1000px]"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onRestoreFocus();
        }}
      >
        {skill ? (
          <SkillPreviewBody
            key={skill.id}
            skill={skill}
            title={title}
            locale={locale}
            estimatedMicroUsd={estimatedMicroUsd}
            onUse={onUse}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
