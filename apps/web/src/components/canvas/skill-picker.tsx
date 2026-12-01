import { CaretDownIcon, CheckIcon, PuzzlePieceIcon } from "@phosphor-icons/react";
import type { AgentSkillMetadata } from "@repo/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api, unwrap } from "@/lib/api";
import { cn } from "@/lib/utils";
import { homeSkills } from "@/pages/home/home-skills";
import type { ComposerSkillAttrs } from "./chat-composer-skill-node";
import {
  initialPreviewSkillId,
  previewSkill,
  productSkillsForPicker,
  type SkillPickerRowTone,
  skillPickerRowTone,
  skillShownInPreview,
} from "./skill-picker-state";

const SKILL_ROW_CLASS: Record<SkillPickerRowTone, string> = {
  idle: "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
  preview: "bg-accent text-foreground",
  selected: "bg-muted font-medium text-foreground",
  "selected-preview": "bg-accent font-medium text-foreground",
};

export function SkillPicker({
  committedSkillId = null,
  disabled = false,
  onSelect,
}: {
  committedSkillId?: string | null;
  disabled?: boolean;
  onSelect: (skill: ComposerSkillAttrs) => void;
}) {
  const { t } = useTranslation("canvas");
  const [open, setOpen] = useState(false);
  const [skills, setSkills] = useState<AgentSkillMetadata[]>([]);
  const [previewSkillId, setPreviewSkillId] = useState<string>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || skills.length > 0) return;
    setLoading(true);
    void unwrap(api.api.agent.skills.list.$post({}))
      .then((data) => setSkills(productSkillsForPicker(data.skills)))
      .catch(() => setSkills([]))
      .finally(() => setLoading(false));
  }, [open, skills.length]);

  useEffect(() => {
    if (!open) return;
    setPreviewSkillId((current) =>
      initialPreviewSkillId(
        skills.map((skill) => skill.id),
        committedSkillId,
        current,
      ),
    );
  }, [committedSkillId, open, skills]);

  const shownSkill = skillShownInPreview(skills, previewSkillId);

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
      <PopoverContent
        side="top"
        align="start"
        collisionPadding={12}
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="z-330 flex w-[min(90vw,680px)] max-h-[min(70dvh,var(--radix-popover-content-available-height,70dvh))] flex-col overflow-hidden p-0"
      >
        {loading ? (
          <p className="px-2.5 py-2 text-xs text-muted-foreground">{t("chat.skills.loading")}</p>
        ) : null}
        {!loading && skills.length === 0 ? (
          <p className="px-2.5 py-2 text-xs text-muted-foreground">{t("chat.skills.empty")}</p>
        ) : null}
        {!loading && shownSkill ? (
          <div className="grid h-[min(70dvh,480px)] max-h-[min(70dvh,var(--radix-popover-content-available-height,70dvh))] grid-rows-[minmax(0,10rem)_minmax(0,1fr)] overflow-hidden md:grid-cols-[minmax(150px,0.7fr)_minmax(280px,1.3fr)] md:grid-rows-1">
            <div className="min-h-0 overflow-y-auto overscroll-contain border-border md:border-r">
              {(["deliverable", "effect"] as const).map((kind) => {
                const group = skills.filter((skill) => skill.kind === kind);
                if (!group.length) return null;
                return (
                  <section key={kind}>
                    <h3 className="px-3 pt-3 pb-1 text-xs font-semibold">
                      {t(kind === "deliverable" ? "brandBoard.deliverables" : "brandBoard.effects")}
                    </h3>
                    {group.map((skill) => {
                      const title = t(`agent.skills.${skill.id}`, { defaultValue: skill.title });
                      const tone = skillPickerRowTone(skill.id, shownSkill.id, committedSkillId);
                      const committed = tone === "selected" || tone === "selected-preview";
                      return (
                        <button
                          type="button"
                          key={skill.id}
                          onClick={() => setPreviewSkillId(previewSkill(previewSkillId, skill.id))}
                          onFocus={() => setPreviewSkillId(previewSkill(previewSkillId, skill.id))}
                          onMouseEnter={() =>
                            setPreviewSkillId(previewSkill(previewSkillId, skill.id))
                          }
                          aria-pressed={committed}
                          className={cn(
                            "flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs transition-colors",
                            SKILL_ROW_CLASS[tone],
                          )}
                        >
                          <span className="min-w-0 flex-1 truncate">{title}</span>
                          {committed ? (
                            <CheckIcon
                              className="h-3.5 w-3.5 shrink-0"
                              weight="bold"
                              aria-hidden="true"
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </section>
                );
              })}
            </div>
            <SkillPreview
              skill={shownSkill}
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
  onSelect: (skill: ComposerSkillAttrs) => void;
  t: ReturnType<typeof useTranslation<"canvas">>["t"];
}) {
  const title = t(`agent.skills.${skill.id}`, { defaultValue: skill.title });
  const style = homeSkills.find((item) => item.route === `/${skill.id}`);
  const requiresPhoto = style && "requiresPhoto" in style;
  const description = t(`agent.skills.${skill.id}Description`, {
    defaultValue: style?.copy.en[1] ?? skill.description,
  });

  return (
    <div className="flex min-h-0 flex-col">
      <div
        data-skill-picker-preview
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3"
      >
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground/80">
            {skill.id === "logo-brand-board"
              ? t("brandBoard.input")
              : t(requiresPhoto ? "chat.skills.requiredPhoto" : "chat.skills.optionalReference")}
          </p>
        </div>
        {style ? (
          <div className="grid grid-cols-2 gap-2">
            <SkillPreviewImage
              contain={requiresPhoto}
              src={style.beforeSrc}
              label={t("chat.skills.originalLabel")}
            />
            <SkillPreviewImage
              contain={requiresPhoto}
              src={style.afterSrc}
              label={t("chat.skills.resultLabel")}
            />
          </div>
        ) : null}
      </div>
      <div data-skill-picker-confirm className="shrink-0 border-t border-border bg-popover p-3">
        <Button
          type="button"
          size="sm"
          className="w-full"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onSelect({ skillId: skill.id, title, version: skill.version })}
        >
          {t("chat.skills.useSkill")}
        </Button>
      </div>
    </div>
  );
}

function SkillPreviewImage({
  src,
  label,
  contain,
}: {
  src: string;
  label: string;
  contain?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-md border border-border bg-muted">
      <CdnImage
        src={src}
        alt=""
        className={`aspect-[4/3] w-full ${contain ? "object-contain" : "object-cover"}`}
        loading="lazy"
      />
      <p className="px-2 py-1 text-[10px] text-muted-foreground">{label}</p>
    </div>
  );
}
