import type { AdminAgentConversationListInput } from "@repo/shared";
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
};

export function clearAdminQueryCache(queryClient: QueryClient) {
  queryClient.removeQueries({ queryKey: adminQueryKeys.root });
}
