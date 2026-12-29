import { type NodeFlowDocument, TTS_SPEED_MAX, TTS_SPEED_MIN } from "@repo/shared";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { NodeFlowAudioGenerationInput } from "@/components/node-flow/audio-node-panel";
import { getNodeFlowNodeSize } from "@/lib/node-flow";
import {
  buildNodeFlowAudioSubtitlePayload,
  getAudioNodeGenerationOutcome,
  shouldCreateNodeFlowAudioSubtitle,
} from "@/lib/node-flow-audio-node";
import { getNodeFlowTextSize } from "@/lib/node-flow-node-size";
import { findFreeNodeFlowPosition, NODE_FLOW_GAP } from "@/lib/node-flow-placement";
import { getNodeFlowUpstreamText } from "@/lib/node-flow-references";
import {
  AudioClipPending,
  audioClipStorage,
  generateNodeFlowVoiceover,
  nodeFlowAudioRequestKey,
  nodeFlowTtsAttemptSignature,
  type SavedAudioClip,
} from "@/lib/node-flow-tts";
import {
  classifyNodeFlowTtsError,
  describeNodeFlowTtsFailure,
  openNodeFlowTtsPurchase,
  promptNodeFlowTtsKey,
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
  projectId: string,
  save: () => Promise<boolean>,
) {
  const { t } = useTranslation("nodeFlow");
  const scope = useMemo(
    () => ({
      store: ownerId ? audioClipStorage(ownerId, projectId) : null,
      pending: new Map<string, SavedAudioClip>(),
      spent: new Map<string, number>(),
      jobs: new Map<string, AbortController>(),
    }),
    [ownerId, projectId],
  );
  const [running, setRunning] = useState({ scope, nodes: new Set<string>() });
  const active = useRef({ document, editor });
  const { setAudioPending } = editor;
  useLayoutEffect(() => {
    active.current = { document, editor };
    for (const [id, entry] of scope.pending) {
      if (document.nodes.some((node) => node.id === id && node.type === "audio")) continue;
      scope.jobs.get(id)?.abort();
      scope.pending.delete(id);
      scope.store?.remove(entry);
      setAudioPending(id, false);
    }
  }, [document, editor, scope, setAudioPending]);
  useLayoutEffect(
    () => () => {
      for (const job of scope.jobs.values()) job.abort();
      for (const id of scope.pending.keys()) setAudioPending(id, false);
      scope.jobs.clear();
      scope.pending.clear();
    },
    [scope, setAudioPending],
  );

  const generateTts = useCallback(
    async (nodeId: string, input: NodeFlowAudioGenerateInput, restored?: SavedAudioClip) => {
      const { store, jobs, pending, spent } = scope;
      if (!ownerId || !store || jobs.has(nodeId)) return;
      const node = document.nodes.find((entry) => entry.id === nodeId && entry.type === "audio");
      if (!node) return;
      const text = input.text.trim() || getNodeFlowUpstreamText(document, nodeId);
      if (!text) return;
      const controller = new AbortController();
      const { signal } = controller;
      jobs.set(nodeId, controller);
      if (restored) pending.set(nodeId, restored);
      setRunning({ scope, nodes: new Set(jobs.keys()) });
      const toastId = toast.loading(t("audioNode.generating"));
      signal.addEventListener("abort", () => toast.dismiss(toastId), { once: true });
      let clip: SavedAudioClip | undefined;
      const clear = () => {
        if (clip) {
          store.remove(clip);
          pending.delete(nodeId);
          setAudioPending(nodeId, false);
        }
      };
      try {
        const params =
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
        const freshKey =
          restored?.request.requestKey ??
          (await nodeFlowAudioRequestKey({
            projectId,
            nodeId,
            mediaId: node.media?.id,
            input: params,
            attempt: spent.get(nodeId),
          }));
        signal.throwIfAborted();
        let requestKey: string;
        if ("durationSeconds" in params) {
          if (!restored && !(await save())) {
            if (!signal.aborted) toast.error(t("saveFailed"), { id: toastId });
            return;
          }
          clip = await store.exclusive(nodeId, async () => {
            signal.throwIfAborted();
            const latest = active.current.document.nodes.find(
              (item) => item.id === nodeId && item.type === "audio",
            );
            if (!latest || latest.media?.url !== node.media?.url) {
              toast.dismiss(toastId);
              return;
            }
            const existing = store.get(nodeId);
            if (restored && restored.request.requestKey !== existing?.request.requestKey) {
              pending.delete(nodeId);
              toast.info(t("audioNode.updatedElsewhere"), { id: toastId });
              return;
            }
            if (existing) {
              if (
                nodeFlowTtsAttemptSignature(existing.request) ===
                nodeFlowTtsAttemptSignature(params)
              )
                return existing;
              toast.info(t("audioNode.unfinished"), { id: toastId });
              return;
            }
            const entry = {
              ownerId,
              projectId,
              nodeId,
              createdAt: Date.now(),
              mediaUrl: node.media?.url ?? null,
              request: { ...params, requestKey: freshKey },
            };
            if (store.save(entry)) return entry;
            toast.error(t("audioNode.storageUnavailable"), { id: toastId });
          });
          signal.throwIfAborted();
          if (!clip) return;
          pending.set(nodeId, clip);
          setAudioPending(nodeId, true);
          requestKey = clip.request.requestKey;
        } else {
          if (store.get(nodeId)) {
            toast.info(t("audioNode.unfinished"), { id: toastId });
            return;
          }
          requestKey = freshKey;
        }
        const asset = await generateNodeFlowVoiceover(
          clip?.request ?? params,
          requestKey,
          ownerId,
          signal,
        );
        const apply = async () => {
          signal.throwIfAborted();
          const current = active.current.document.nodes.find(
            (entry) => entry.id === nodeId && entry.type === "audio",
          );
          if (!current || (clip && store.get(nodeId)?.request.requestKey !== requestKey)) {
            if (clip) clear();
            if (current && clip) toast.info(t("audioNode.updatedElsewhere"), { id: toastId });
            else toast.dismiss(toastId);
            return false;
          }
          if (current.media?.id !== asset.assetId) {
            if (
              (current.media?.url ?? null) !== (clip ? clip.mediaUrl : (node.media?.url ?? null))
            ) {
              clear();
              toast.dismiss(toastId);
              return false;
            }
            const accepted = active.current.editor.updateNode(
              nodeId,
              {
                media: {
                  id: asset.assetId,
                  url: asset.url,
                  ...(asset.durationSeconds && asset.durationSeconds > 0
                    ? { duration: asset.durationSeconds }
                    : {}),
                },
                title: current.title !== node.title ? current.title : asset.title || node.title,
              },
              Boolean(clip),
            );
            if (!accepted) {
              toast.error(t("audioNode.failed"), { id: toastId });
              return false;
            }
          }
          if (clip && !(await save())) {
            if (!signal.aborted) toast.error(t("saveFailed"), { id: toastId });
            return false;
          }
          signal.throwIfAborted();
          clear();
          return true;
        };
        if (!(await (clip ? store.exclusive(nodeId, apply) : apply()))) return;
        const subtitleRequested =
          "withSubtitles" in input && shouldCreateNodeFlowAudioSubtitle(input.withSubtitles, text);
        let subtitlePersisted = !subtitleRequested;
        if (subtitleRequested) {
          const payload = buildNodeFlowAudioSubtitlePayload(nodeId, text);
          if (payload) {
            const size = getNodeFlowNodeSize(node);
            const textNode = editor.addNode(
              "text",
              findFreeNodeFlowPosition(document.nodes, {
                ...getNodeFlowTextSize(payload.text),
                x: node.position.x,
                y: node.position.y + size.height + NODE_FLOW_GAP.y,
              }),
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
        if (signal.aborted) return;
        if (error instanceof AudioClipPending) {
          toast.info(t("audioNode.pending"), { id: toastId });
          return;
        }
        if (shouldResetNodeFlowTtsAttempt(error)) spent.set(nodeId, (spent.get(nodeId) ?? 0) + 1);
        if (
          shouldResetNodeFlowTtsAttempt(error) ||
          (clip &&
            typeof error === "object" &&
            error &&
            "code" in error &&
            error.code === "QUOTE_CHANGED")
        )
          clear();
        if (promptNodeFlowTtsKey(error)) toast.dismiss(toastId);
        else {
          toast.error(describeNodeFlowTtsFailure(error, t, "audioNode", t("audioNode.failed")), {
            id: toastId,
          });
          if (classifyNodeFlowTtsError(error).kind === "insufficientBalance")
            void openNodeFlowTtsPurchase();
        }
      } finally {
        if (jobs.get(nodeId) === controller) {
          jobs.delete(nodeId);
          setRunning({ scope, nodes: new Set(jobs.keys()) });
        }
      }
    },
    [document, editor, ownerId, t, projectId, scope, save, setAudioPending],
  );

  const resume = useEffectEvent((entry: SavedAudioClip) => {
    if (
      !active.current.document.nodes.some(
        (node) => node.id === entry.nodeId && node.type === "audio",
      )
    ) {
      scope.store?.remove(entry);
      return;
    }
    void generateTts(entry.nodeId, entry.request, entry);
  });
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) for (const entry of scope.store?.list() ?? []) resume(entry);
    });
    return () => {
      cancelled = true;
    };
  }, [scope]);

  return {
    generating: running.scope === scope ? running.nodes : new Set<string>(),
    generateTts,
    contextProps: {
      onGenerateAudio: generateTts,
      onUploadAudio: upload,
      getRunningAudioClip: (id: string) =>
        scope.jobs.has(id) ? scope.pending.get(id)?.request : undefined,
    },
  };
}
