import { type NodeFlowDocument, TTS_SPEED_MAX, TTS_SPEED_MIN } from "@repo/shared";
import { useCallback, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { NodeFlowAudioGenerationInput } from "@/components/node-flow/audio-node-panel";
import { getNodeFlowNodeSize } from "@/lib/node-flow";
import {
  buildNodeFlowAudioSubtitlePayload,
  getAudioNodeGenerationOutcome,
  shouldCreateNodeFlowAudioSubtitle,
} from "@/lib/node-flow-audio-node";
import { getNodeFlowUpstreamText } from "@/lib/node-flow-references";
import {
  generateNodeFlowVoiceover,
  type NodeFlowTtsAttempt,
  nextNodeFlowTtsAttempt,
} from "@/lib/node-flow-tts";
import {
  classifyNodeFlowTtsError,
  describeNodeFlowTtsFailure,
  openNodeFlowTtsPurchase,
  shouldResetNodeFlowTtsAttempt,
} from "@/lib/node-flow-tts-error";
import type { useNodeFlowEditor } from "./use-node-flow-editor";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;

export type NodeFlowAudioGenerateInput = NodeFlowAudioGenerationInput;

/**
 * D06 audio node host: TTS generation through the existing voiceover API, audio media write-back,
 * optional auto-connected subtitle text node, plus the node upload entry. The audio card/panel never
 * call the provider themselves.
 */
export function useNodeFlowAudioNode(
  document: NodeFlowDocument,
  editor: NodeFlowEditor,
  upload: (nodeId?: string) => void,
  ownerId: string | undefined,
) {
  const { t } = useTranslation("nodeFlow");
  const active = useRef({ ownerId, document, editor });
  useLayoutEffect(() => {
    active.current = { ownerId, document, editor };
    return () => {
      active.current.ownerId = undefined;
    };
  }, [ownerId, document, editor]);
  const inFlight = useRef(new Set<string>());
  // Pending idempotency keys per node so a failed retry of the same payload reuses its request key.
  const attempts = useRef(new Map<string, NodeFlowTtsAttempt>());

  const generateTts = useCallback(
    async (nodeId: string, input: NodeFlowAudioGenerateInput) => {
      if (!ownerId) return;
      const node = document.nodes.find((entry) => entry.id === nodeId && entry.type === "audio");
      if (!node) {
        attempts.current.delete(nodeId);
        return;
      }
      const text = input.text.trim() || getNodeFlowUpstreamText(document, nodeId);
      if (!text || inFlight.current.has(nodeId)) return;
      inFlight.current.add(nodeId);
      const toastId = toast.loading(t("audioNode.generating"));
      const voiceoverInput =
        "durationSeconds" in input
          ? { ...input, text }
          : {
              approvedMicroUsd: input.approvedMicroUsd,
              model: input.model,
              text,
              voiceId: input.voiceId,
              speed: Number.isFinite(input.speed)
                ? Math.min(TTS_SPEED_MAX, Math.max(TTS_SPEED_MIN, input.speed))
                : 1,
            };
      // One generate action owns one idempotency key; a failed retry reuses it unchanged.
      const attempt = nextNodeFlowTtsAttempt(attempts.current.get(nodeId) ?? null, voiceoverInput);
      attempts.current.set(nodeId, attempt);
      try {
        const asset = await generateNodeFlowVoiceover(voiceoverInput, attempt.requestKey, ownerId);
        // The request reached the server: the next generate starts a new logical attempt.
        const current = active.current.document.nodes.find(
          (entry) => entry.id === nodeId && entry.type === "audio",
        );
        if (
          active.current.ownerId !== ownerId ||
          !current ||
          current.media?.url !== node.media?.url
        ) {
          toast.dismiss(toastId);
          return;
        }
        const accepted = active.current.editor.updateNode(nodeId, {
          media: {
            id: asset.assetId,
            url: asset.url,
            ...(asset.durationSeconds && asset.durationSeconds > 0
              ? { duration: asset.durationSeconds }
              : {}),
          },
          title: asset.title || node.title,
        });
        if (!accepted) {
          toast.error(t("audioNode.failed"), { id: toastId });
          return;
        }
        attempts.current.delete(nodeId);
        const subtitleRequested =
          "withSubtitles" in input && shouldCreateNodeFlowAudioSubtitle(input.withSubtitles, text);
        let subtitlePersisted = !subtitleRequested;
        if (subtitleRequested) {
          const payload = buildNodeFlowAudioSubtitlePayload(nodeId, text);
          if (payload) {
            const size = getNodeFlowNodeSize(node);
            const textNode = editor.addNode(
              "text",
              { x: node.position.x, y: node.position.y + size.height + 80 },
              [nodeId],
            );
            if (textNode) {
              subtitlePersisted = editor.updateNode(textNode.id, {
                text: payload.text,
                title: payload.title,
              });
              if (!subtitlePersisted) editor.remove([textNode.id]);
            }
          }
        }
        const outcome = getAudioNodeGenerationOutcome({
          audioPersisted: true,
          subtitleRequested,
          subtitlePersisted,
        });
        if (outcome === "success") toast.success(t("audioNode.generated"), { id: toastId });
        else toast.error(t("audioNode.subtitleFailed"), { id: toastId });
      } catch (error) {
        if (active.current.ownerId !== ownerId) {
          toast.dismiss(toastId);
          return;
        }
        if (shouldResetNodeFlowTtsAttempt(error)) {
          attempts.current.delete(nodeId);
        }
        // Otherwise the attempt (and its key) stays pending so a retry after a rate limit or top-up
        // replays the same request instead of paying twice.
        toast.error(describeNodeFlowTtsFailure(error, t, "audioNode", t("audioNode.failed")), {
          id: toastId,
        });
        if (classifyNodeFlowTtsError(error).kind === "insufficientBalance") {
          void openNodeFlowTtsPurchase();
        }
      } finally {
        inFlight.current.delete(nodeId);
      }
    },
    [document, editor, ownerId, t],
  );

  return {
    generateTts,
    contextProps: { onGenerateAudio: generateTts, onUploadAudio: upload },
  };
}
