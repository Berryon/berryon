import { CaretDownIcon, PuzzlePieceIcon } from "@phosphor-icons/react";
import type { AgentSkillMetadata } from "@repo/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api, unwrap } from "@/lib/api";
import { styleCollection } from "../../../marketing/data/style-collection";

export function SkillPicker({
  disabled = false,
  onSelect,
}: {
  disabled?: boolean;
  onSelect: (skill: { skillId: string; title: string }) => void;
}) {
  const { t } = useTranslation("canvas");
  const [open, setOpen] = useState(false);
  const [skills, setSkills] = useState<AgentSkillMetadata[]>([]);
  const [selectedSkillId, setSelectedSkillId] = useState<string>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || skills.length > 0) return;
    setLoading(true);
    void unwrap(api.api.agent.skills.list.$post({}))
      .then((data) => {
        setSkills(data.skills);
        setSelectedSkillId((current) => current ?? data.skills[0]?.id);
      })
      .catch(() => setSkills([]))
      .finally(() => setLoading(false));
  }, [open, skills.length]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          aria-label={t("chat.skills.title")}
          className="h-8 gap-1.5 rounded-lg px-2 text-xs text-muted-foreground"
        >
          <PuzzlePieceIcon className="h-3.5 w-3.5" />
          {t("chat.skills.title")}
          <CaretDownIcon className="h-3 w-3" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="z-330 w-[min(90vw,680px)] overflow-hidden p-0">
        {loading ? (
          <p className="px-2.5 py-2 text-xs text-muted-foreground">{t("chat.skills.loading")}</p>
        ) : null}
        {!loading && skills.length === 0 ? (
          <p className="px-2.5 py-2 text-xs text-muted-foreground">{t("chat.skills.empty")}</p>
        ) : null}
        {!loading && skills.length > 0 ? (
          <div className="grid max-h-[min(70vh,480px)] grid-cols-1 overflow-y-auto md:grid-cols-[minmax(150px,0.7fr)_minmax(280px,1.3fr)] md:overflow-hidden">
            <div className="max-h-40 overflow-y-auto border-border md:max-h-none md:border-r">
              {skills.map((skill) => {
                const title = t(`agent.skills.${skill.id}`, { defaultValue: skill.title });
                const isSelected = selectedSkillId === skill.id;
                return (
                  <button
                    type="button"
                    key={skill.id}
                    onClick={() => setSelectedSkillId(skill.id)}
                    onFocus={() => setSelectedSkillId(skill.id)}
                    onMouseEnter={() => setSelectedSkillId(skill.id)}
                    aria-pressed={isSelected}
                    className={`flex w-full items-center px-3 py-2.5 text-left text-xs transition-colors ${
                      isSelected
                        ? "bg-accent font-medium text-foreground"
                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                    }`}
                  >
                    {title}
                  </button>
                );
              })}
            </div>
            <SkillPreview
              skill={skills.find((skill) => skill.id === selectedSkillId) ?? skills[0]}
              onSelect={(skill) => {
                onSelect(skill);
                setOpen(false);
              }}
              t={t}
            />
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function SkillPreview({
  skill,
  onSelect,
  t,
}: {
  skill: AgentSkillMetadata;
  onSelect: (skill: { skillId: string; title: string }) => void;
  t: ReturnType<typeof useTranslation<"canvas">>["t"];
}) {
  const title = t(`agent.skills.${skill.id}`, { defaultValue: skill.title });
  const style = styleCollection.find((item) => item.route === `/${skill.id}`);
  const description = t(`agent.skills.${skill.id}Description`, {
    defaultValue: style?.copy.en[1] ?? skill.description,
  });

  return (
    <div className="flex min-h-[250px] flex-col gap-3 p-3">
      <div>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground/80">
          {t("chat.skills.optionalReference")}
        </p>
      </div>
      {style ? (
        <div className="grid grid-cols-2 gap-2">
          <SkillPreviewImage src={style.beforeSrc} label={t("chat.skills.originalLabel")} />
          <SkillPreviewImage src={style.afterSrc} label={t("chat.skills.resultLabel")} />
        </div>
      ) : null}
      <Button
        type="button"
        size="sm"
        className="mt-auto w-full"
        onClick={() => onSelect({ skillId: skill.id, title })}
      >
        {t("chat.skills.useSkill")}
      </Button>
    </div>
  );
}

function SkillPreviewImage({ src, label }: { src: string; label: string }) {
  return (
    <div className="overflow-hidden rounded-md border border-border bg-muted">
      <CdnImage src={src} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
      <p className="px-2 py-1 text-[10px] text-muted-foreground">{label}</p>
    </div>
  );
}
