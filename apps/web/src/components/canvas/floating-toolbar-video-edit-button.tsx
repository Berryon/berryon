import { VideoCameraIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function FloatingToolbarVideoEditButton({
  onActivate,
  compact,
}: {
  onActivate: () => void;
  compact: boolean;
}) {
  const { t } = useTranslation("canvas");
  const label = t("actionBar.videoEdit.title");

  const button = (
    <button
      type="button"
      onClick={onActivate}
      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-transparent px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent/80"
      aria-label={label}
    >
      <VideoCameraIcon className="h-4 w-4" />
      {!compact && <span>{label}</span>}
    </button>
  );

  return compact ? (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  ) : (
    button
  );
}
