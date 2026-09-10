import { Shimmer } from "@/components/ui/shimmer";
import { useTranslation } from "react-i18next";
import { AgentIcon } from "./agent-icon";

export function AgentThinkingIndicator() {
  const { t } = useTranslation("canvas");
  const label = t("chat.workingLabel");

  return (
    <output
      data-agent-thinking-indicator
      className="inline-flex h-9 w-fit items-center gap-2 rounded-full bg-background/70 py-1 pr-3.5 pl-2 text-xs font-medium text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.62)]"
    >
      <AgentIcon working className="h-5 w-5 shrink-0" />
      <Shimmer>{label}</Shimmer>
    </output>
  );
}
