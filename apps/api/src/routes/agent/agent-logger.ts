/**
 * Agent JSONL Logger
 * Writes structured logs for each agent conversation turn to a JSONL file.
 * Organized by projectId: logs/agent/{projectId}/{date}.jsonl
 * Test script logs go to: logs/agent/test/{date}.jsonl
 */

import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const LOG_ROOT = join(process.cwd(), "logs", "agent");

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

  // Flow control
  shouldContinue: boolean;

  // Anomalies — anything unexpected
  anomalies: string[];
}

interface SessionLog {
  sessionId: string;
  projectId: string;
  userId?: string;
  timestamp: string;
  userMessage: string;
  model: string;
  totalTurns: number;
  totalDurationMs: number;
  finalMessageTexts: string[];
  turns: TurnLog[];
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

function getLogFilePath(projectId: string): string {
  const dir = join(LOG_ROOT, projectId);
  ensureDir(dir);
  const date = new Date().toISOString().slice(0, 10);
  return join(dir, `${date}.jsonl`);
}

export function writeSessionLog(log: SessionLog): void {
  // Skip file I/O during unit tests — test runner uses its own logger
  if (process.env.NODE_ENV === "test") return;

  const line = `${JSON.stringify(log)}\n`;
  try {
    appendFileSync(getLogFilePath(log.projectId), line, "utf-8");
  } catch (err) {
    console.error("[AgentLogger] Failed to write log:", err);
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

export type { TurnLog, SessionLog };
