import { canUseModelWithPlan } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { AgentState } from "@/stores/agent-store-types";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { openSubscriptionDialog } from "@/stores/use-subscription-store";

export function getActiveSubscriptionBlock(
  state: Pick<AgentState, "chatHistory" | "chatComposerMode" | "isWorking" | "activeProjectId">,
  projectId: string | null,
) {
  if (
    !projectId ||
    state.activeProjectId !== projectId ||
    state.isWorking ||
    state.chatComposerMode !== "agent"
  )
    return null;
  const message = state.chatHistory.at(-1);
  if (
    message?.role !== "assistant" ||
    message.mode !== "agent" ||
    message.run?.status !== "blocked"
  )
    return null;
  return message.run.reason ?? null;
}

export function AgentSubscriptionNotice() {
  const projectId = useAIStore((state) => state.projectId);
  const reason = useAgentStore((state) => getActiveSubscriptionBlock(state, projectId));
  const { t } = useTranslation("canvas");
  const { data } = useQuery({
    queryKey: ["user", "me"],
    enabled: !!reason,
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success) throw new Error("Could not load subscription");
      return json.data;
    },
  });
  if (!reason || (data?.plan && canUseModelWithPlan(data.plan.effectiveTier, reason.modelId)))
    return null;
  return (
    <div
      data-agent-subscription-notice
      className="mx-3 mb-2 flex min-w-0 items-center gap-3 rounded-xl border border-border bg-popover/95 p-3 shadow-lg"
    >
      <p role="status" className="min-w-0 flex-1 text-sm text-foreground">
        {t("agentEvents.process.subscriptionTitle")}
      </p>
      <Button
        size="sm"
        className="shrink-0"
        onClick={() => openSubscriptionDialog({ planId: reason.requiredTier })}
      >
        {t("agentEvents.process.upgrade")}
      </Button>
    </div>
  );
}
