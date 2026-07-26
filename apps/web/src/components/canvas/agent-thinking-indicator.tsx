import { useTranslation } from "react-i18next";
import { ThinkingOrb } from "thinking-orbs";

export function AgentThinkingIndicator() {
  const { t } = useTranslation("canvas");
  const label = t("chat.workingLabel");

  return (
    <output
      data-agent-thinking-indicator
      className="inline-flex h-9 w-fit items-center gap-2 rounded-full bg-background/70 py-1 pr-3.5 pl-2 text-xs font-medium text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.62)]"
    >
      <ThinkingOrb
        state="shaping"
        size={20}
        role="presentation"
        aria-hidden="true"
        className="shrink-0"
      />
      <span className="agent-thinking-shimmer">{label}</span>
    </output>
  );
}
