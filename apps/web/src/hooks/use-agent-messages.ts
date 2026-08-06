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

export interface AgentMessagePageCursor {
  createdAt: string;
  id: string;
}

export interface AgentMessagePage {
  messages: Array<{
    id: string;
    role: string;
    content: AgentMessageSegment[];
    createdAt: string;
  }>;
  nextCursor: AgentMessagePageCursor | null;
  hasMore: boolean;
}

interface AgentMessagePageResponse {
  success: boolean;
  data: AgentMessagePage;
  error?: { message: string };
}

/**
 * Fetch one page of agent chat history for a project. Without a cursor this
 * returns the newest page; `direction: "older"` pages back in time and
 * `direction: "newer"` pages forward from the cursor.
 */
export async function fetchAgentMessagePage(
  projectId: string,
  options: {
    direction?: "older" | "newer";
    cursor?: AgentMessagePageCursor | null;
    limit?: number;
  } = {},
): Promise<AgentMessagePage> {
  const searchParams = new URLSearchParams({ projectId });
  searchParams.set("direction", options.direction ?? "older");
  if (options.limit) searchParams.set("limit", String(options.limit));
  if (options.cursor) searchParams.set("cursor", JSON.stringify(options.cursor));

  const res = await fetch(`${env.VITE_API_URL}/api/agent/messages?${searchParams}`, {
    credentials: "include",
  });
  const json = (await res.json()) as AgentMessagePageResponse;
  if (!json.success) {
    throw new Error(json.error?.message || "Failed to fetch messages");
  }
  return json.data;
}

export function useAgentMessages(projectId: string | undefined) {
  return useQuery({
    queryKey: agentMessageKeys.detail(projectId!),
    queryFn: () => fetchAgentMessagePage(projectId!),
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
        queryClient.setQueryData(agentMessageKeys.detail(projectId), {
          messages: [],
          nextCursor: null,
          hasMore: false,
        });
        queryClient.setQueryData(agentEventKeys.detail(projectId), []);
        queryClient.invalidateQueries({ queryKey: agentMessageKeys.detail(projectId) });
        queryClient.invalidateQueries({ queryKey: agentEventKeys.detail(projectId) });
      }
    },
  });
}
