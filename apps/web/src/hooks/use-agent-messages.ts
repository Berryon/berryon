/**
 * Agent Messages Hooks
 * TanStack Query hooks for fetching and clearing agent chat history
 */

import type { AgentMessageSegment, AgentRunState } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { env } from "@/env";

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
    run?: AgentRunState;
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
    signal?: AbortSignal;
  } = {},
): Promise<AgentMessagePage> {
  const searchParams = new URLSearchParams({ projectId });
  searchParams.set("direction", options.direction ?? "older");
  if (options.limit) searchParams.set("limit", String(options.limit));
  if (options.cursor) searchParams.set("cursor", JSON.stringify(options.cursor));

  const res = await fetch(`${env.VITE_API_URL}/api/agent/messages?${searchParams}`, {
    credentials: "include",
    signal: options.signal,
  });
  const json = (await res.json()) as AgentMessagePageResponse;
  if (!json.success) {
    throw new Error(json.error?.message || "Failed to fetch messages");
  }
  return json.data;
}

export function useAgentMessages(projectId: string | undefined, userId?: string) {
  return useQuery({
    queryKey: [...agentMessageKeys.detail(projectId!), userId],
    queryFn: ({ signal }) => fetchAgentMessagePage(projectId!, { signal }),
    enabled: !!projectId && !!userId,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
}
