/**
 * Agent Messages Hooks
 * TanStack Query hooks for fetching and clearing agent chat history
 */

import { env } from "@/env";
import { agentEventKeys } from "@/hooks/use-agent-events";
import type { AgentMessageSegment } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export const agentMessageKeys = {
  all: ["agent-messages"] as const,
  detail: (projectId: string) => [...agentMessageKeys.all, projectId] as const,
};

interface AgentMessageResponse {
  success: boolean;
  data: {
    messages: Array<{
      id: string;
      role: string;
      content: AgentMessageSegment[];
      createdAt: string;
    }>;
  };
  error?: { message: string };
}

/**
 * Fetch agent chat history for a project
 */
export function useAgentMessages(projectId: string | undefined) {
  return useQuery({
    queryKey: agentMessageKeys.detail(projectId!),
    queryFn: async () => {
      const res = await fetch(`${env.VITE_API_URL}/api/agent/messages?projectId=${projectId}`, {
        credentials: "include",
      });
      const json = (await res.json()) as AgentMessageResponse;
      if (!json.success) {
        throw new Error(json.error?.message || "Failed to fetch messages");
      }
      return json.data.messages;
    },
    enabled: !!projectId,
  });
}

/**
 * Clear all agent messages for a project
 */
export function useClearAgentMessages(projectId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const res = await fetch(`${env.VITE_API_URL}/api/agent/messages?projectId=${projectId}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = (await res.json()) as { success: boolean; data: { deleted: number } };
      if (!json.success) {
        throw new Error("Failed to clear messages");
      }
      return json.data;
    },
    onSuccess: () => {
      if (projectId) {
        queryClient.setQueryData(agentMessageKeys.detail(projectId), []);
        queryClient.setQueryData(agentEventKeys.detail(projectId), []);
        queryClient.invalidateQueries({ queryKey: agentMessageKeys.detail(projectId) });
        queryClient.invalidateQueries({ queryKey: agentEventKeys.detail(projectId) });
      }
    },
  });
}
