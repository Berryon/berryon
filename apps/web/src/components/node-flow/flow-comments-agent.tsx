import type { NodeFlowNode, ReviewThread } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { AgentIcon } from "@/components/canvas/agent-icon";
import { Button } from "@/components/ui/button";
import { flowCommentDraft } from "@/lib/flow-comment-draft";
import { useAgentStore } from "@/stores/use-agent-store";
import { readFlowAgentDraftText } from "./flow-agent-composer";

export function AskAgentButton({
  projectId,
  thread,
  nodes,
  onOpenAgent,
}: {
  projectId: string;
  thread: ReviewThread;
  nodes: readonly NodeFlowNode[];
  onOpenAgent: () => void;
}) {
  const { t } = useTranslation(["review", "nodeFlow"]);
  const ask = () => {
    const { composerDraft, setComposerDraft } = useAgentStore.getState();
    const current = readFlowAgentDraftText(projectId) || composerDraft;
    const draft = flowCommentDraft(thread, nodes, current, (type) =>
      t(type === "playlist" ? "nodeFlow:film.title" : `nodeFlow:media.${type}`),
    );
    if (draft === null) return;
    setComposerDraft(draft);
    onOpenAgent();
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>("[data-agent-composer-input]")?.focus(),
    );
  };
  return (
    <Button size="sm" variant="ghost" onClick={ask}>
      <AgentIcon working={false} />
      {t("askAgent")}
    </Button>
  );
}
