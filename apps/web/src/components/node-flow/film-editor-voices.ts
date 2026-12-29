import {
  FILM_VOICE_LEAD_SECONDS,
  listTtsVoices,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowVoice,
  TTS_MODELS,
} from "@repo/shared";
import { quoteFilmAudio, usedVoice } from "@/lib/flow-agent-film";
import {
  type FilmVoiceSeconds,
  getFilmVoiceLength,
  isFilmVoicePending,
} from "@/lib/node-flow-film-sound";
import type { NodeFlowTimelinePlan } from "@/lib/node-flow-timeline";
import { defaultNodeFlowTtsVoiceId } from "@/lib/node-flow-tts";
import type { Shot } from "./film-editor-cut";

const CUT_TOLERANCE_SECONDS = 0.05;

export interface FilmVoiceBlock {
  nodeId: string;
  text: string;
  state: "ready" | "pending" | "text";
  url: string | null;
  start: number;
  duration: number;
  cutSeconds: number;
}

export function filmVoiceBlocks(
  plan: Pick<NodeFlowTimelinePlan, "shots">,
  voiceSeconds: FilmVoiceSeconds,
): FilmVoiceBlock[] {
  let offset = 0;
  return plan.shots.flatMap((shot) => {
    const shotStart = offset;
    offset += shot.duration;
    const pending = isFilmVoicePending(shot);
    const url = shot.voiceoverUrl;
    if (!shot.narration && !url && !pending) return [];
    const lead = Math.min(FILM_VOICE_LEAD_SECONDS, shot.duration);
    const room = shot.duration - lead;
    const spoken = url ? voiceSeconds(shot) : undefined;
    const over = spoken === undefined ? 0 : spoken - room;
    let state: FilmVoiceBlock["state"] = "text";
    if (url) state = "ready";
    else if (pending) state = "pending";
    return [
      {
        nodeId: shot.nodeId,
        text: shot.narration || shot.voiceoverName || "",
        state,
        url,
        start: shotStart + lead,
        duration: spoken === undefined ? room : getFilmVoiceLength(spoken, shot.duration),
        cutSeconds: over > CUT_TOLERANCE_SECONDS ? over : 0,
      },
    ];
  });
}

export function filmVoiceNode(document: NodeFlowDocument, shot: Shot): NodeFlowNode | undefined {
  return shot.voiceoverNodeId
    ? document.nodes.find((node) => node.id === shot.voiceoverNodeId && node.type === "audio")
    : undefined;
}

export function isFilmVoiceStale(document: NodeFlowDocument, shot: Shot): boolean {
  const script = filmVoiceNode(document, shot)?.draft.prompt.trim();
  const text = shot.narration.trim();
  return !!shot.voiceoverUrl && !!script && !!text && script !== text;
}

export function filmVoiceLabel(document: NodeFlowDocument, shot: Shot): string | null {
  const draft = filmVoiceNode(document, shot)?.draft.audio;
  if (draft?.mode !== "voice") return shot.voiceoverName;
  const voices: readonly { id: string; label: string }[] = listTtsVoices(draft.model);
  return voices.find((voice) => voice.id === draft.voiceId)?.label ?? draft.voiceId;
}

export function quoteFilmVoice(
  document: NodeFlowDocument,
  shot: Shot,
  billingEnabled: boolean,
): number | null {
  const draft = filmVoiceNode(document, shot)?.draft.audio;
  const model = TTS_MODELS[0].id;
  let voice: NodeFlowVoice = usedVoice(document) ?? {
    model,
    voiceId: defaultNodeFlowTtsVoiceId(model),
    speed: 1,
  };
  if (draft?.mode === "voice")
    voice = { model: draft.model, voiceId: draft.voiceId, speed: draft.speed };
  return quoteFilmAudio(
    document,
    { voice, lines: [{ nodeId: shot.nodeId, text: shot.narration }] },
    billingEnabled,
  );
}
