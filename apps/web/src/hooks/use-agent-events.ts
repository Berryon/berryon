/**
 * Agent Events Hooks
 * Hydrates Agent Runtime v2 event history for the current project.
 */

import type { AgentEvent } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { env } from "@/env";
import { useAgentStore } from "@/stores/use-agent-store";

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

export async function fetchAgentEvents(projectId: string): Promise<AgentEvent[]> {
  const res = await fetch(
    `${env.VITE_API_URL}/api/agent/events?projectId=${encodeURIComponent(projectId)}`,
    {
      credentials: "include",
    },
  );
  const json = (await res.json()) as AgentEventsResponse;
  if (!json.success) {
    throw new Error(json.error?.message || "Failed to fetch agent events");
  }
  return json.data.events;
}

export function useAgentEvents(projectId: string | undefined) {
  const hydrateAgentEvents = useAgentStore((s) => s.hydrateAgentEvents);
  const query = useQuery({
    queryKey: agentEventKeys.detail(projectId ?? ""),
    queryFn: () => fetchAgentEvents(projectId ?? ""),
    enabled: !!projectId,
  });

  useEffect(() => {
    if (projectId && query.data) {
      hydrateAgentEvents(projectId, query.data);
    }
  }, [hydrateAgentEvents, projectId, query.data]);

  return query;
}
