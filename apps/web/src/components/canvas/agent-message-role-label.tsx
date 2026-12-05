import { useTranslation } from "react-i18next";
import { AgentIcon } from "./agent-icon";

export function AgentMessageRoleLabel({ working }: { working: boolean }) {
  const { t } = useTranslation("canvas");

  return (
    <div className="flex items-center gap-1.5 px-1 text-[11px] font-medium text-muted-foreground">
      <AgentIcon working={working} className="h-3.5 w-3.5 text-foreground" />
      <span>{t("chat.assistantName")}</span>
    </div>
  );
}
