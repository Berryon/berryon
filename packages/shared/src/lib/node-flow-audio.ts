import type { NodeFlowDocument, NodeFlowMedia, NodeFlowNode } from "../schemas/node-flow";
import {
  type AudioClipInput,
  audioClipSchema,
  type TtsGenerateInput,
  ttsGenerateSchema,
} from "../schemas/tts";
import { getNodeFlowUpstreamText } from "./node-flow-references";
import { quoteAudioClipMicroUsd, quoteTtsMicroUsd } from "./tts-pricing";

export type NodeFlowAudioInput = Omit<TtsGenerateInput, "requestKey"> | AudioClipInput;

export interface NodeFlowAudioRequest {
  input: NodeFlowAudioInput;
  microUsd: number;
}

export interface FlowAudioSubmission {
  kind: "audio";
  nodeId: string;
  input: NodeFlowAudioInput;
}

export interface FlowAudioReceipt {
  kind: "audio";
  nodeId: string;
  media: NodeFlowMedia | null;
}

export function isFlowAudio<T extends object>(
  value: T | null | undefined,
): value is Extract<T, { kind: "audio" }> {
  return !!value && "kind" in value && value.kind === "audio";
}

const REQUEST_KEY = "preview";

export function resolveNodeFlowAudioRequest(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  billingEnabled = true,
): NodeFlowAudioRequest {
  const draft = node.draft.audio;
  if (node.type !== "audio" || !draft) throw new Error("unsupportedNodeType");
  const text = node.draft.prompt.trim() || getNodeFlowUpstreamText(document, node.id).trim();
  if (!text) throw new Error("missingPrompt");
  if (draft.mode === "voice") {
    const microUsd = billingEnabled
      ? quoteTtsMicroUsd({ modelId: draft.model, textLength: text.length }).microUsd
      : 0;
    const parsed = ttsGenerateSchema.safeParse({
      model: draft.model,
      voiceId: draft.voiceId,
      speed: draft.speed,
      text,
      approvedMicroUsd: microUsd,
    });
    if (!parsed.success) throw new Error("invalidAudioParameters");
    return { input: parsed.data, microUsd };
  }
  const { mode, durationSeconds } = draft;
  const microUsd = billingEnabled ? quoteAudioClipMicroUsd(mode, durationSeconds).microUsd : 0;
  const parsed = audioClipSchema.safeParse({
    model: mode,
    text,
    durationSeconds,
    approvedMicroUsd: microUsd,
    requestKey: REQUEST_KEY,
    ...(draft.mode === "music" && { instrumental: draft.instrumental }),
  });
  if (!parsed.success) throw new Error("invalidAudioParameters");
  const { requestKey: _preview, ...input } = parsed.data;
  return { input, microUsd };
}
