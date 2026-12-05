export interface TurnAnomalyInput {
  rawText: string;
  stopReason: string;
  hasMessageTag: boolean;
  messageEnvelopeRequired?: boolean;
  toolUseBlocks: Array<{ name: string }>;
  ttfcMs: number | null;
  processorRetry?: boolean;
}

/**
 * Shared anomaly detection for agent turns. Used by the local JSONL session
 * logger and by the production PostgreSQL trace so both surfaces agree on
 * what counts as an unexpected turn.
 */
export function buildTurnAnomalies(input: TurnAnomalyInput): string[] {
  const anomalies: string[] = [];

  if (input.messageEnvelopeRequired !== false && !input.hasMessageTag && input.rawText.trim()) {
    anomalies.push("NO_MESSAGE_TAG");
  }
  if (
    input.messageEnvelopeRequired !== false &&
    !input.hasMessageTag &&
    input.toolUseBlocks.length > 0
  ) {
    anomalies.push("TOOL_USE_WITHOUT_MESSAGE");
  }
  if (input.stopReason === "tool_calls" && input.toolUseBlocks.length === 0) {
    anomalies.push("TOOL_USE_STOP_BUT_NO_TOOLS");
  }
  if (input.ttfcMs !== null && input.ttfcMs > 5000) {
    anomalies.push("SLOW_TTFC");
  }
  if (input.processorRetry) {
    anomalies.push("PROCESSOR_RETRY");
  } else if (input.rawText.length === 0 && input.toolUseBlocks.length === 0) {
    anomalies.push("EMPTY_RESPONSE");
  }
  return anomalies;
}
