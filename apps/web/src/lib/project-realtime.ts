import { env } from "@/env";

export type ProjectRealtimeEvent =
  | {
      kind: "generation_task";
      projectId: string;
      taskId: string;
      status: string;
    }
  | {
      kind: "agent_question";
      projectId: string;
      runId: string;
      questionId: string;
      status: string;
    }
  | {
      kind: "project_review";
      projectId: string;
      revision?: number;
    };

type Listener = (event: ProjectRealtimeEvent) => void;

interface ProjectChannel {
  projectId: string;
  listeners: Set<Listener>;
  eventSource: EventSource | null;
  connected: boolean;
  crossProcessRealtime: boolean;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  reconnectAttempt: number;
}

const channels = new Map<string, ProjectChannel>();
const MAX_RECONNECT_DELAY_MS = 15_000;
const BASE_RECONNECT_DELAY_MS = 1_000;

function buildEventsUrl(projectId: string): string {
  const base = env.VITE_API_URL.replace(/\/$/, "");
  return `${base}/api/projects/${encodeURIComponent(projectId)}/events`;
}

function connectChannel(channel: ProjectChannel): void {
  if (typeof window === "undefined" || typeof window.EventSource === "undefined") {
    return;
  }
  if (channel.eventSource || channel.listeners.size === 0) return;

  const source = new EventSource(buildEventsUrl(channel.projectId), { withCredentials: true });
  channel.eventSource = source;

  const handlePayload = (raw: string) => {
    try {
      const parsed = JSON.parse(raw) as ProjectRealtimeEvent;
      for (const listener of channel.listeners) {
        listener(parsed);
      }
    } catch {
      // Ignore malformed SSE frames.
    }
  };

  source.addEventListener("connected", (event) => {
    channel.connected = true;
    channel.reconnectAttempt = 0;
    try {
      const payload = JSON.parse((event as MessageEvent<string>).data) as {
        crossProcessRealtime?: boolean;
      };
      channel.crossProcessRealtime = payload.crossProcessRealtime === true;
    } catch {
      channel.crossProcessRealtime = false;
    }
  });

  source.addEventListener("generation_task", (event) => {
    channel.connected = true;
    handlePayload((event as MessageEvent<string>).data);
  });

  source.addEventListener("agent_question", (event) => {
    channel.connected = true;
    handlePayload((event as MessageEvent<string>).data);
  });

  source.addEventListener("project_review", (event) => {
    channel.connected = true;
    handlePayload((event as MessageEvent<string>).data);
  });

  source.onerror = () => {
    channel.connected = false;
    channel.crossProcessRealtime = false;
    source.close();
    if (channel.eventSource === source) {
      channel.eventSource = null;
    }
    if (channel.listeners.size === 0) return;

    const delay = Math.min(
      MAX_RECONNECT_DELAY_MS,
      BASE_RECONNECT_DELAY_MS * 2 ** Math.min(channel.reconnectAttempt, 4),
    );
    channel.reconnectAttempt += 1;
    channel.reconnectTimer = setTimeout(() => {
      channel.reconnectTimer = null;
      connectChannel(channel);
    }, delay);
  };
}

function closeChannel(channel: ProjectChannel): void {
  channel.connected = false;
  channel.crossProcessRealtime = false;
  if (channel.reconnectTimer) {
    clearTimeout(channel.reconnectTimer);
    channel.reconnectTimer = null;
  }
  if (channel.eventSource) {
    channel.eventSource.close();
    channel.eventSource = null;
  }
  channels.delete(channel.projectId);
}

/**
 * Reference-counted SSE subscription per projectId. Multiple consumers
 * (GenerationTaskSync, useAgentQuestions) share a single browser EventSource.
 */
export function subscribeProjectRealtime(projectId: string, listener: Listener): () => void {
  if (!projectId || typeof window === "undefined" || typeof window.EventSource === "undefined") {
    return () => undefined;
  }

  let channel = channels.get(projectId);
  if (!channel) {
    channel = {
      projectId,
      listeners: new Set(),
      eventSource: null,
      connected: false,
      crossProcessRealtime: false,
      reconnectTimer: null,
      reconnectAttempt: 0,
    };
    channels.set(projectId, channel);
  }

  channel.listeners.add(listener);
  connectChannel(channel);

  return () => {
    const active = channels.get(projectId);
    if (!active) return;
    active.listeners.delete(listener);
    if (active.listeners.size === 0) {
      closeChannel(active);
    }
  };
}

export function isProjectRealtimeConnected(projectId: string): boolean {
  const channel = channels.get(projectId);
  return Boolean(channel?.connected && channel.crossProcessRealtime);
}
