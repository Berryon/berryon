import { GameController } from "@phosphor-icons/react";
import { type AgentSkillCatalogEntry, isOfficialSkillId, publicMediaAssets } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { HomeToolsRow } from "@/components/home-tools/home-tools-row";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { AppLanguage } from "@/i18n/config";
import { api, unwrap } from "@/lib/api";
import { homeSkills } from "./home-skills";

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
  const style = homeSkills.find((style) => style.route === `/${skill.id}`);
  if (style)
    return {
      title: style.copy[locale][0],
      src: style.afterSrc,
      position: style.position,
      fit: "cover" as const,
      samples: [style.beforeSrc, style.afterSrc].map((src, index) => ({
        captionKey:
          index === 0 ? "canvas:chat.skills.originalLabel" : "canvas:chat.skills.resultLabel",
        caption: undefined,
        src,
        alt: style.copy[locale][0],
      })),
    };
  const cover = skill.cover && "assetKey" in skill.cover ? skill.cover : skill.samples[0];
  const position = cover?.focalPoint?.map((n) => `${n * 100}%`).join(" ");
  return {
    title: skill.title,
    src: cover && publicMediaAssets[cover.assetKey]?.url,
    position,
    fit: cover?.crop ?? "cover",
    samples: skill.samples.map((sample) => ({
      src: publicMediaAssets[sample.assetKey]?.url,
      captionKey: undefined,
      caption:
        skill.slots.find((slot) => slot.key === sample.slot)?.name[locale] ?? sample.alt[locale],
      alt: sample.alt[locale],
    })),
  };
}

export function SkillCatalog({
  catalog,
  locale,
  selected,
  onUse,
}: {
  catalog: ReturnType<typeof useHomeCatalog>;
  locale: AppLanguage;
  selected?: string;
  onUse: (skill: AgentSkillCatalogEntry, title: string) => void;
}) {
  const { t } = useTranslation("projects");
  const [preview, setPreview] = useState<AgentSkillCatalogEntry | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const restoreFocus = useRef(true);
  const skills = catalog.data ?? [];
  const recommended = skills.filter((s) => s.recommended);
  const titleFor = (s: AgentSkillCatalogEntry) =>
    t(`canvas:agent.skills.${s.id}`, {
      defaultValue: t(`home.catalog.names.${s.id}`, { defaultValue: cardMedia(s, locale).title }),
    });
  function collection(title: string, items: AgentSkillCatalogEntry[]) {
    return (
      <section aria-label={title} className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 lg:grid-cols-4">
          {items.map((skill, index) => {
            const media = cardMedia(skill, locale);
            const name = titleFor(skill);
            return (
              <article
                key={skill.id}
                className="overflow-hidden rounded-xl border border-border bg-card"
              >
                <button
                  type="button"
                  aria-label={t("home.skills.previewLabel", { title: name })}
                  aria-haspopup="dialog"
                  onClick={(e) => {
                    trigger.current = e.currentTarget;
                    restoreFocus.current = true;
                    setPreview(skill);
                  }}
                  className="block aspect-[4/3] w-full overflow-hidden bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {media.src ? (
                    <CdnImage
                      src={media.src}
                      alt={skill.cover?.alt[locale] ?? name}
                      loading={index < 4 ? "eager" : "lazy"}
                      className="h-full w-full"
                      style={{ objectFit: media.fit, objectPosition: media.position }}
                    />
                  ) : (
                    <GameController
                      aria-hidden="true"
                      className="m-auto size-14 text-muted-foreground"
                    />
                  )}
                </button>
                <div className="space-y-1.5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold">{name}</h3>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 shrink-0"
                      aria-pressed={selected === skill.id}
                      aria-label={t("home.skills.useLabel", { title: name })}
                      onClick={() => onUse(skill, name)}
                    >
                      {t("home.skills.use")}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {[
                      ...skill.inputs
                        .filter((role) => role.min)
                        .map((role) => role.label[locale] + (role.min > 1 ? ` × ${role.min}` : "")),
                      t("home.catalog.outputs", {
                        count: skill.slots.reduce((n, slot) => n + slot.count, 0),
                      }),
                    ].join(" · ")}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    );
  }
  return (
    <div className="mt-8 space-y-8 pb-8">
      {recommended.length > 0 && collection(t("home.catalog.recommended"), recommended)}
      <HomeToolsRow />
      {catalog.isError ? (
        <p role="alert">
          {t("home.catalog.error")}{" "}
          <Button variant="outline" size="sm" onClick={() => void catalog.refetch()}>
            {t("common:actions.retry")}
          </Button>
        </p>
      ) : (
        collection(t("home.catalog.all"), skills)
      )}
      <Dialog
        open={!!preview}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
      >
        <DialogContent
          className="max-h-[88dvh] overflow-y-auto sm:max-w-3xl"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (restoreFocus.current) trigger.current?.focus();
          }}
        >
          {preview && (
            <>
              <DialogTitle>{titleFor(preview)}</DialogTitle>
              <DialogDescription>
                {t(`canvas:agent.skills.${preview.id}Description`, {
                  defaultValue: preview.description,
                })}
              </DialogDescription>
              {cardMedia(preview, locale).samples.map(
                ({ src, alt, caption, captionKey }) =>
                  src && (
                    <figure key={`${src}-${alt}`}>
                      <CdnImage
                        src={src}
                        alt={alt}
                        className="max-h-[65vh] w-full rounded-lg object-contain"
                      />
                      <figcaption className="mt-1 text-sm text-muted-foreground">
                        {captionKey ? t(captionKey) : caption}
                      </figcaption>
                    </figure>
                  ),
              )}
              <Button
                onClick={() => {
                  restoreFocus.current = false;
                  setPreview(null);
                  onUse(preview, titleFor(preview));
                }}
              >
                {t("home.skills.use")}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
