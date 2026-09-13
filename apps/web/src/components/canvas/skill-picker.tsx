import { CaretDownIcon, PuzzlePieceIcon } from "@phosphor-icons/react";
import type { AgentSkillMetadata } from "@repo/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api, unwrap } from "@/lib/api";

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
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || skills.length > 0) return;
    setLoading(true);
    void unwrap(api.api.agent.skills.list.$post({}))
      .then((data) => setSkills(data.skills))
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
      <PopoverContent
        align="start"
        className="z-330 max-h-[min(70vh,420px)] w-72 overflow-y-auto p-1.5"
      >
        {loading ? (
          <p className="px-2.5 py-2 text-xs text-muted-foreground">{t("chat.skills.loading")}</p>
        ) : null}
        {!loading && skills.length === 0 ? (
          <p className="px-2.5 py-2 text-xs text-muted-foreground">{t("chat.skills.empty")}</p>
        ) : null}
        {skills.map((skill) => (
          <button
            type="button"
            key={skill.id}
            onClick={() => {
              onSelect({
                skillId: skill.id,
                title: t(`agent.skills.${skill.id}`, { defaultValue: skill.title }),
              });
              setOpen(false);
            }}
            className="flex w-full flex-col items-start rounded-md px-2.5 py-2 text-left hover:bg-accent"
          >
            <span className="text-xs font-medium text-foreground">
              {t(`agent.skills.${skill.id}`, { defaultValue: skill.title })}
            </span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
