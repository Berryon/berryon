/**
 * Agent JSONL Logger
 * Writes structured logs for each agent conversation turn to a JSONL file.
 * One file per day, stored in apps/api/logs/agent/
 */

import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const LOG_DIR = join(process.cwd(), "logs", "agent");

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
  timestamp: string;
  userMessage: string;
  model: string;
  totalTurns: number;
  totalDurationMs: number;
  finalMessageTexts: string[];
  turns: TurnLog[];
  error?: string;
}

let ensuredDir = false;

function ensureLogDir() {
  if (ensuredDir) return;
  try {
    mkdirSync(LOG_DIR, { recursive: true });
    ensuredDir = true;
  } catch {
    // ignore
  }
}

function getLogFilePath(): string {
  const date = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  return join(LOG_DIR, `agent-${date}.jsonl`);
}

export function writeSessionLog(log: SessionLog): void {
  ensureLogDir();
  const line = `${JSON.stringify(log)}\n`;
  try {
    appendFileSync(getLogFilePath(), line, "utf-8");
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
