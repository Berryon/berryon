import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { getDocumentLanguage } from "@/lib/public-locale";
import { styleCollection } from "../../../marketing/data/style-collection";

export function HomeSkillsSection({
  selectedSkillId,
  onSelect,
}: {
  selectedSkillId: string | null;
  onSelect: (skill: { skillId: string; title: string }) => void;
}) {
  const { t, i18n } = useTranslation("projects");
  const locale = getDocumentLanguage(
    useLocation().pathname,
    i18n.resolvedLanguage ?? i18n.language,
  );

  return (
    <section className="mx-auto mt-10 w-full max-w-6xl px-4 sm:px-6" aria-labelledby="skills-title">
      <div className="mb-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground/70">
          {t("home.skills.eyebrow")}
        </p>
        <h2 id="skills-title" className="mt-1 text-xl font-semibold tracking-tight">
          {t("home.skills.title")}
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t("home.skills.description")}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {styleCollection.map((style) => {
          const [title] = style.copy[locale];
          const skillId = style.route.replace(/^\//, "");
          const selected = skillId === selectedSkillId;
          return (
            <button
              key={skillId}
              type="button"
              aria-pressed={selected}
              aria-label={t("home.skills.label", { title })}
              onClick={() => onSelect({ skillId, title })}
              className={`group overflow-hidden rounded-xl border text-left outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-ring ${selected ? "border-foreground/80 bg-muted/50" : "border-border bg-card hover:bg-muted/55"}`}
            >
              <div className="relative aspect-square overflow-hidden bg-muted">
                <CdnImage
                  src={style.afterSrc}
                  alt={title}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  style={{ objectPosition: style.position }}
                  width={600}
                  height={600}
                />
                <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-background/95 via-background/68 to-transparent px-2.5 pb-2.5 pt-8">
                  <h3 className="line-clamp-2 text-sm font-medium leading-5 text-foreground">
                    {title}
                  </h3>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
