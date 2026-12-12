import type {
  AdminAgentConversationListInput,
  AdminAgentConversationProjectListInput,
  AdminGenerationTaskListInput,
  HealthIssueInput,
  HealthOverviewInput,
} from "@repo/shared";
import type { QueryClient } from "@tanstack/react-query";

type AdminIdentity = string | null | undefined;

function identityRoot(userId: AdminIdentity) {
  return ["admin", "identity", userId ?? null] as const;
}

export const adminQueryKeys = {
  root: ["admin"] as const,
  identityRoot,
  check: (userId: AdminIdentity) => [...identityRoot(userId), "check"] as const,
  usersRoot: (userId: AdminIdentity) => [...identityRoot(userId), "users"] as const,
  usersList: (userId: AdminIdentity, params: { page: number; search: string }) =>
    [...identityRoot(userId), "users", params] as const,
  feedbackRoot: (userId: AdminIdentity) => [...identityRoot(userId), "feedback"] as const,
  feedbackList: (userId: AdminIdentity, params: { page: number; status?: string }) =>
    [...identityRoot(userId), "feedback", params] as const,
  generationTasksRoot: (userId: AdminIdentity) =>
    [...identityRoot(userId), "generation-tasks"] as const,
  generationTaskList: (userId: AdminIdentity, input: AdminGenerationTaskListInput) =>
    [...identityRoot(userId), "generation-tasks", "list", input] as const,
  generationTaskDetail: (userId: AdminIdentity, taskId: string | null) =>
    [...identityRoot(userId), "generation-tasks", "detail", taskId] as const,
  agentHealthRoot: (userId: AdminIdentity) => [...identityRoot(userId), "agent-health"] as const,
  agentHealthOverview: (userId: AdminIdentity, input: HealthOverviewInput) =>
    [...identityRoot(userId), "agent-health", "overview", input] as const,
  agentHealthIssue: (userId: AdminIdentity, input: HealthIssueInput) =>
    [...identityRoot(userId), "agent-health", "issue", input] as const,
  agentConversationsRoot: (userId: AdminIdentity) =>
    [...identityRoot(userId), "agent-conversations"] as const,
  agentConversationListsRoot: (userId: AdminIdentity) =>
    [...identityRoot(userId), "agent-conversations", "list"] as const,
  agentConversationList: (userId: AdminIdentity, input: AdminAgentConversationListInput) =>
    [...identityRoot(userId), "agent-conversations", "list", input] as const,
  agentConversationDetailsRoot: (userId: AdminIdentity) =>
    [...identityRoot(userId), "agent-conversations", "detail"] as const,
  agentConversationDetail: (userId: AdminIdentity, runId: string | null) =>
    [...identityRoot(userId), "agent-conversations", "detail", runId] as const,
  agentConversationProjectsList: (
    userId: AdminIdentity,
    input: AdminAgentConversationProjectListInput,
  ) => [...identityRoot(userId), "agent-conversations", "projects", input] as const,
  agentConversationProjectDetail: (
    userId: AdminIdentity,
    projectId: string | null,
    toolFilter: string,
  ) =>
    [
      ...identityRoot(userId),
      "agent-conversations",
      "project-detail",
      projectId,
      toolFilter,
    ] as const,
};

export function clearAdminQueryCache(queryClient: QueryClient) {
  queryClient.removeQueries({ queryKey: adminQueryKeys.root });
}
