import { useSession } from "@/lib/auth-client";
import { useState } from "react";
import { AgentConversationProjectDetailSheet } from "./agent-conversation-project-detail-sheet";
import { AgentConversationProjectsPanel } from "./agent-conversation-projects-panel";
import { AgentRunDetailSheet } from "./agent-run-detail-sheet";

export function AgentConversationsPanel() {
  const { data: session } = useSession();
  const userId = session?.user.id;
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <AgentConversationProjectsPanel userId={userId} onViewProject={setSelectedProjectId} />

      <AgentConversationProjectDetailSheet
        projectId={selectedProjectId}
        userId={userId}
        onOpenChange={(open) => {
          if (!open) setSelectedProjectId(null);
        }}
        onViewRun={(runId) => {
          setSelectedRunId(runId);
        }}
      />
      <AgentRunDetailSheet
        runId={selectedRunId}
        userId={userId}
        onOpenChange={(open) => {
          if (!open) setSelectedRunId(null);
        }}
      />
    </div>
  );
}
