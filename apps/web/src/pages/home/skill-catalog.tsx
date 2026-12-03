import { GameController } from "@phosphor-icons/react";
import { type AgentSkillCatalogEntry, isOfficialSkillId, publicMediaAssets } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { HomeToolsRow } from "@/components/home-tools/home-tools-row";
import { Button } from "@/components/ui/button";
import type { AppLanguage } from "@/i18n/config";
import { api, unwrap } from "@/lib/api";
import { cn } from "@/lib/utils";
import { homeSkills } from "./home-skills";
import { SkillPreviewDialog } from "./skill-preview-dialog";

export function useHomeCatalog(enabled: boolean) {
  return useQuery({
    queryKey: ["home", "official-skills"],
    enabled,
    queryFn: async ({ signal }) => {
      const { skills } = await unwrap(api.api.agent.skills.list.$post({}, { init: { signal } }));
      return skills
        .filter((skill) => isOfficialSkillId(skill.id))
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    },
  });
}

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
  const cover = skill.cover && "assetKey" in skill.cover ? skill.cover : skill.samples[0];
  const position = cover?.focalPoint?.map((n) => `${n * 100}%`).join(" ");
  return {
    title: skill.title,
    src: cover && publicMediaAssets[cover.assetKey]?.url,
    position,
    fit: cover?.crop ?? "cover",
  };
}

export function SkillCatalog({
  catalog,
  locale,
  selected,
  quotedSkillId,
  quotedCredits,
  onUse,
}: {
  catalog: ReturnType<typeof useHomeCatalog>;
  locale: AppLanguage;
  selected?: string;
  quotedSkillId?: string;
  quotedCredits?: number;
  onUse: (skill: AgentSkillCatalogEntry, title: string) => void;
}) {
  // Skill names come from the canvas namespace, so load it with projects to keep cards, preview and chip in sync.
  const { t } = useTranslation(["projects", "canvas"]);
  const [preview, setPreview] = useState<AgentSkillCatalogEntry | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const restoreFocus = useRef(true);
  const skills = catalog.data ?? [];
  const recommended = skills.filter((s) => s.recommended);
  const regularSkills = recommended.length > 0 ? skills.filter((s) => !s.recommended) : skills;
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
        <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {items.map((skill, index) => {
            const media = cardMedia(skill, locale);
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
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <span className="truncate text-[13px] font-semibold text-foreground">{name}</span>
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

  const previewCredits = preview && quotedSkillId === preview.id ? quotedCredits : undefined;

  return (
    <div className="mt-7 space-y-6 pb-8">
      <HomeToolsRow />
      {recommended.length > 0
        ? collection(
            t("home.catalog.recommended"),
            t("home.catalog.recommendedSubtitle"),
            recommended,
          )
        : null}
      {catalog.isError ? (
        <p role="alert" className="text-sm text-muted-foreground">
          {t("home.catalog.error")}{" "}
          <Button variant="outline" size="sm" onClick={() => void catalog.refetch()}>
            {t("common:actions.retry")}
          </Button>
        </p>
      ) : (
        collection(t("home.catalog.skillsTitle"), t("home.catalog.skillsSubtitle"), regularSkills)
      )}
      <SkillPreviewDialog
        skill={preview}
        title={preview ? titleFor(preview) : ""}
        locale={locale}
        estimatedCredits={previewCredits}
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
