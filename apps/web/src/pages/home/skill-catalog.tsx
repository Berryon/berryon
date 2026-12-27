import { GameController } from "@phosphor-icons/react";
import type { AgentSkillCatalogEntry } from "@repo/shared";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { HomeToolsRow } from "@/components/home-tools/home-tools-row";
import { Button } from "@/components/ui/button";
import type { useSkillCatalog } from "@/hooks/use-skill-catalog";
import type { AppLanguage } from "@/i18n/config";
import { skillPreviewMedia } from "@/lib/skill-preview-media";
import { cn } from "@/lib/utils";
import { posterStyles } from "@/site/data/poster-styles";
import { homeSkills } from "./home-skills";
import { SkillPreviewDialog } from "./skill-preview-dialog";

function cardMedia(skill: AgentSkillCatalogEntry, locale: AppLanguage) {
  const style = homeSkills.find((item) => item.route === `/${skill.id}`);
  if (style) {
    return {
      title: style.copy[locale][0],
      src: style.afterSrc,
      position: style.position,
      fit: "cover" as const,
    };
  }
  const cover = skillPreviewMedia(skill)[0];
  const position = cover?.focalPoint?.map((n) => `${n * 100}%`).join(" ");
  return {
    title: skill.title,
    src: cover?.src,
    position,
    fit: cover?.crop ?? "cover",
  };
}

export function SkillCatalog({
  catalog,
  locale,
  selected,
  onUse,
}: {
  catalog: ReturnType<typeof useSkillCatalog>;
  locale: AppLanguage;
  selected?: string;
  onUse: (skill: AgentSkillCatalogEntry, title: string) => void;
}) {
  // Skill names come from the canvas namespace, so load it with projects to keep cards, preview and chip in sync.
  const { t } = useTranslation(["projects", "canvas"]);
  const [preview, setPreview] = useState<AgentSkillCatalogEntry | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const restoreFocus = useRef(true);
  const skills = catalog.data ?? [];
  const posters = skills.filter((skill) => posterStyles.some((poster) => poster.id === skill.id));
  const otherSkills = skills.filter((skill) => !posters.includes(skill));
  const titleFor = (s: AgentSkillCatalogEntry) =>
    t(`canvas:agent.skills.${s.id}`, {
      defaultValue: t(`home.catalog.names.${s.id}`, { defaultValue: cardMedia(s, locale).title }),
    });

  function collection(title: string, subtitle: string, items: AgentSkillCatalogEntry[]) {
    if (items.length === 0) return null;
    return (
      <section aria-label={title}>
        <div className="mb-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">{title}</h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <div
          className={cn(
            "grid gap-2.5",
            items === posters
              ? "grid-cols-[repeat(auto-fit,minmax(min(100%,178px),1fr))]"
              : "grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4",
          )}
        >
          {items.map((skill, index) => {
            const media = cardMedia(skill, locale);
            const poster = posterStyles.find((item) => item.id === skill.id);
            const name = titleFor(skill);
            const isSelected = selected === skill.id;
            const outputCount = skill.slots.reduce((n, slot) => n + slot.count, 0);
            return (
              <button
                key={skill.id}
                type="button"
                data-skill-card={skill.id}
                aria-label={t("home.skills.previewLabel", { title: name })}
                aria-haspopup="dialog"
                aria-current={isSelected ? "true" : undefined}
                onClick={(event) => {
                  trigger.current = event.currentTarget;
                  restoreFocus.current = true;
                  setPreview(skill);
                }}
                className={cn(
                  "group flex flex-col overflow-hidden rounded-xl border bg-card text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected
                    ? "border-primary ring-1 ring-primary/40"
                    : "border-border/70 hover:border-border",
                )}
              >
                {poster ? (
                  <div className="grid aspect-[3/2] w-full grid-cols-2 overflow-hidden bg-muted">
                    {[poster.afterSrc, poster.alternateSrc].map((src) => (
                      <CdnImage
                        key={src}
                        src={src}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="size-full object-contain"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="aspect-[16/10] w-full overflow-hidden bg-muted">
                    {media.src ? (
                      <CdnImage
                        src={media.src}
                        alt={skill.cover?.alt[locale] ?? name}
                        loading={index < 4 ? "eager" : "lazy"}
                        decoding="async"
                        className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
                        style={{ objectFit: media.fit, objectPosition: media.position }}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <GameController
                          aria-hidden={true}
                          className="size-10 text-muted-foreground"
                        />
                      </div>
                    )}
                  </div>
                )}
                <div className="flex w-full items-center justify-between gap-2 px-3 py-2.5">
                  <span className="line-clamp-2 text-[13px] font-semibold text-foreground">
                    {name}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                    {t("home.catalog.shortOutputs", { count: outputCount })}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <div className="mt-7 space-y-6 pb-8">
      <HomeToolsRow />
      {catalog.isError ? (
        <p role="alert" className="text-sm text-muted-foreground">
          {t("home.catalog.error")}{" "}
          <Button variant="outline" size="sm" onClick={() => void catalog.refetch()}>
            {t("common:actions.retry")}
          </Button>
        </p>
      ) : (
        <>
          {collection(
            t("home.catalog.recommended"),
            t("home.catalog.recommendedSubtitle"),
            otherSkills.filter((skill) => skill.recommended),
          )}
          {collection(t("canvas:chat.skills.posters"), t("home.catalog.posterSubtitle"), posters)}
          {collection(
            t("home.catalog.skillsTitle"),
            t("home.catalog.skillsSubtitle"),
            otherSkills.filter((skill) => !skill.recommended),
          )}
        </>
      )}
      <SkillPreviewDialog
        skill={preview}
        title={preview ? titleFor(preview) : ""}
        locale={locale}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
        onUse={(chosen, title) => {
          restoreFocus.current = false;
          setPreview(null);
          onUse(chosen, title);
        }}
        onRestoreFocus={() => {
          if (restoreFocus.current) trigger.current?.focus();
        }}
      />
    </div>
  );
}
