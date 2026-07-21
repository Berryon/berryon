/**
 * Agent JSONL Logger
 * Writes append-only session transcripts for agent conversations.
 * Organized by projectId for now: logs/agent/{projectId}/session.jsonl
 */

import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { appLogger } from "../../lib/logger";

const LOG_ROOT = join(process.cwd(), "logs", "agent");
const SESSION_LOG_VERSION = 1;
const sessionLogger = appLogger.child({ component: "agent-session-log" });

interface TurnLog {
  // Session identity
  sessionId: string;
  turnIndex: number;
  timestamp: string;

  // LLM request
  model: string;
  systemPromptChars: number;
  messageCount: number;
  toolCount: number;

  // LLM response
  rawText: string;
  stopReason: string;
  ttfcMs: number | null;
  totalMs: number;

  // Message parsing
  hasMessageTag: boolean;

  // Tool use
  toolUseBlocks: { name: string; inputKeys: string[] }[];
  toolStatuses: {
    name: string;
    status: string;
    taskId?: string;
    hasGenerationTask: boolean;
    error?: string;
  }[];

  // Flow control
  shouldContinue: boolean;

  // Anomalies — anything unexpected
  anomalies: string[];
}

type AgentRunLogStatus = "completed" | "failed" | "cancelled" | "waiting_for_confirmation";

interface AgentRunSessionLog {
  sessionId: string;
  projectId: string;
  userId?: string;
  runId: string;
  userMessageId?: string;
  startedAt: string;
  finishedAt: string;
  userMessage: string;
  model: string;
  status: AgentRunLogStatus;
  totalTurns: number;
  totalDurationMs: number;
  finalMessageTexts: string[];
  turns: TurnLog[];
  error?: string;
}

type AgentSessionLogEvent =
  | AgentSessionStartedEvent
  | AgentSessionUserMessageEvent
  | AgentSessionRunStartedEvent
  | AgentSessionLlmTurnEvent
  | AgentSessionAssistantMessageEvent
  | AgentSessionRunFinishedEvent;

interface AgentSessionEventBase {
  version: typeof SESSION_LOG_VERSION;
  timestamp: string;
  sessionId: string;
  projectId: string;
  userId?: string;
}

interface AgentSessionStartedEvent extends AgentSessionEventBase {
  type: "session_started";
}

interface AgentSessionRunEventBase extends AgentSessionEventBase {
  runId: string;
}

interface AgentSessionUserMessageEvent extends AgentSessionRunEventBase {
  type: "user_message";
  messageId?: string;
  text: string;
}

interface AgentSessionRunStartedEvent extends AgentSessionRunEventBase {
  type: "agent_run_started";
  model: string;
}

interface AgentSessionLlmTurnEvent extends AgentSessionRunEventBase {
  type: "llm_turn";
  turn: TurnLog;
}

interface AgentSessionAssistantMessageEvent extends AgentSessionRunEventBase {
  type: "assistant_message";
  textBlocks: string[];
}

interface AgentSessionRunFinishedEvent extends AgentSessionRunEventBase {
  type: "agent_run_finished";
  status: AgentRunLogStatus;
  totalTurns: number;
  totalDurationMs: number;
  finalMessageTextCount: number;
  error?: string;
}

const ensuredDirs = new Set<string>();

function ensureDir(dir: string) {
  if (ensuredDirs.has(dir)) return;
  try {
    mkdirSync(dir, { recursive: true });
    ensuredDirs.add(dir);
  } catch {
    // ignore
  }
}

function sanitizePathPart(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128) || "unknown";
}

export function getSessionLogFilePath(projectId: string): string {
  const dir = join(LOG_ROOT, sanitizePathPart(projectId));
  ensureDir(dir);
  return join(dir, "session.jsonl");
}

export function shouldWriteSessionLog(nodeEnv = process.env.NODE_ENV): boolean {
  return nodeEnv === "development";
}

function createBaseEvent(log: AgentRunSessionLog, timestamp: string): AgentSessionEventBase {
  return {
    version: SESSION_LOG_VERSION,
    timestamp,
    sessionId: log.sessionId,
    projectId: log.projectId,
    ...(log.userId ? { userId: log.userId } : {}),
  };
}

function createRunBaseEvent(log: AgentRunSessionLog, timestamp: string): AgentSessionRunEventBase {
  return {
    ...createBaseEvent(log, timestamp),
    runId: log.runId,
  };
}

export function buildSessionLogEvents(
  log: AgentRunSessionLog,
  options: { includeSessionStarted?: boolean } = {},
): AgentSessionLogEvent[] {
  const events: AgentSessionLogEvent[] = [];

  if (options.includeSessionStarted) {
    events.push({
      ...createBaseEvent(log, log.startedAt),
      type: "session_started",
    });
  }

  events.push({
    ...createRunBaseEvent(log, log.startedAt),
    type: "user_message",
    ...(log.userMessageId ? { messageId: log.userMessageId } : {}),
    text: log.userMessage,
  });

  events.push({
    ...createRunBaseEvent(log, log.startedAt),
    type: "agent_run_started",
    model: log.model,
  });

  for (const turn of log.turns) {
    events.push({
      ...createRunBaseEvent(log, turn.timestamp),
      type: "llm_turn",
      turn,
    });
  }

  if (log.finalMessageTexts.length > 0) {
    events.push({
      ...createRunBaseEvent(log, log.finishedAt),
      type: "assistant_message",
      textBlocks: log.finalMessageTexts,
    });
  }

  events.push({
    ...createRunBaseEvent(log, log.finishedAt),
    type: "agent_run_finished",
    status: log.status,
    totalTurns: log.totalTurns,
    totalDurationMs: Math.round(log.totalDurationMs),
    finalMessageTextCount: log.finalMessageTexts.length,
    ...(log.error ? { error: log.error } : {}),
  });

  return events;
}

export function writeSessionLog(log: AgentRunSessionLog): void {
  if (!shouldWriteSessionLog()) return;

  try {
    const filePath = getSessionLogFilePath(log.projectId);
    const events = buildSessionLogEvents(log, { includeSessionStarted: !existsSync(filePath) });
    const lines = `${events.map((event) => JSON.stringify(event)).join("\n")}\n`;
    appendFileSync(filePath, lines, "utf-8");
  } catch (err) {
    sessionLogger.warn({ err, projectId: log.projectId }, "failed to write agent session log");
  }
}

export function createTurnLog(
  sessionId: string,
  turnIndex: number,
  partial: Omit<TurnLog, "sessionId" | "turnIndex" | "timestamp" | "anomalies">,
): TurnLog {
  const anomalies: string[] = [];

  // Detect anomalies
  if (!partial.hasMessageTag && partial.rawText.trim().length > 0) {
    anomalies.push("NO_MESSAGE_TAG");
  }
  if (!partial.hasMessageTag && partial.toolUseBlocks.length > 0) {
    anomalies.push("TOOL_USE_WITHOUT_MESSAGE");
  }
  if (partial.stopReason === "tool_use" && partial.toolUseBlocks.length === 0) {
    anomalies.push("TOOL_USE_STOP_BUT_NO_TOOLS");
  }
  if (partial.ttfcMs !== null && partial.ttfcMs > 5000) {
    anomalies.push("SLOW_TTFC");
  }
  if (partial.rawText.length === 0 && partial.toolUseBlocks.length === 0) {
    anomalies.push("EMPTY_RESPONSE");
  }

  return {
    sessionId,
    turnIndex,
    timestamp: new Date().toISOString(),
    ...partial,
    anomalies,
  };
}

export type { AgentRunSessionLog, AgentSessionLogEvent, TurnLog };
