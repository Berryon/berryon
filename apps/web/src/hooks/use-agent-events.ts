/**
 * Agent Events Hooks
 * Hydrates Agent Runtime v2 event history for the current project.
 */

import type { AgentEvent } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { env } from "@/env";
import { getCurrentUserId } from "@/lib/auth-client";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";

export const agentEventKeys = {
  all: ["agent-events"] as const,
  detail: (projectId: string) => [...agentEventKeys.all, projectId] as const,
};

interface AgentEventsResponse {
  success: boolean;
  data: {
    events: AgentEvent[];
  };
  error?: { message: string };
}

export async function fetchAgentEvents(
  projectId: string,
  signal?: AbortSignal,
): Promise<AgentEvent[]> {
  const res = await fetch(
    `${env.VITE_API_URL}/api/agent/events?projectId=${encodeURIComponent(projectId)}`,
    {
      credentials: "include",
      signal,
    },
  );
  const json = (await res.json()) as AgentEventsResponse;
  if (!json.success) {
    throw new Error(json.error?.message || "Failed to fetch agent events");
  }
  return json.data.events;
}

export function useAgentEvents(projectId: string | undefined, userId?: string) {
  const hydrateAgentEvents = useAgentStore((s) => s.hydrateAgentEvents);
  const query = useQuery({
    queryKey: [...agentEventKeys.detail(projectId ?? ""), userId],
    queryFn: ({ signal }) => fetchAgentEvents(projectId ?? "", signal),
    enabled: !!projectId && !!userId,
  });

  useEffect(() => {
    if (
      projectId &&
      userId &&
      query.data &&
      getCurrentUserId() === userId &&
      useAIStore.getState().projectId === projectId
    ) {
      hydrateAgentEvents(projectId, query.data, userId);
    }
  }, [hydrateAgentEvents, projectId, query.data, userId]);

  return query;
}
