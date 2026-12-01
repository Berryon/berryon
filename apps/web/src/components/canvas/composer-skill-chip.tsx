import { PuzzlePieceIcon, XIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";

export function ComposerSkillChip({
  skill,
  onRemove,
}: {
  skill: { skillId: string; title: string };
  onRemove: () => void;
}) {
  const { t } = useTranslation("canvas");
  return (
    <span
      contentEditable={false}
      data-composer-skill={skill.skillId}
      className="group relative inline-flex h-7 max-w-[190px] select-none items-center gap-1 rounded-[9px] border border-border/80 bg-background/90 px-2 align-middle text-sm text-foreground"
    >
      <PuzzlePieceIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate font-medium">@{skill.title}</span>
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onRemove();
        }}
        className="-right-1 -top-1 absolute grid h-[17px] w-[17px] place-items-center rounded-full border border-border/80 bg-popover text-muted-foreground shadow-xs transition-opacity hover:bg-accent hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
        aria-label={t("chat.removeSkill")}
      >
        <XIcon className="h-2.5 w-2.5" weight="bold" />
      </button>
    </span>
  );
}
