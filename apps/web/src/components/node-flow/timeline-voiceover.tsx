import type { NodeFlowDocument } from "@repo/shared";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  audioDisplayName,
  type NodeFlowTimelineShotPlan,
  updateNodeFlowTimelineShot,
} from "@/lib/node-flow-timeline";
import type { NodeFlowTimelineAudioUpload } from "./timeline";

type TimelinePatch = (update: (current: NodeFlowDocument) => NodeFlowDocument) => Promise<boolean>;

/**
 * Per-shot voiceover upload/clear. The injected sink owns the actual upload; persistence goes
 * through `apply`, which patches the LATEST document (never the snapshot captured at upload start),
 * so edits made while the upload was in flight can never be reverted by the upload completing.
 */
export function VoiceoverControl({
  shot,
  uploadAudio,
  apply,
  audioNodes = [],
}: {
  shot: NodeFlowTimelineShotPlan;
  uploadAudio?: NodeFlowTimelineAudioUpload;
  apply: TimelinePatch;
  /** Canvas audio nodes that already have media (e.g. TTS narration), offered as voiceover sources. */
  audioNodes?: ReadonlyArray<{ nodeId: string; title: string }>;
}) {
  const { t } = useTranslation("nodeFlow");
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(false);
  const url = shot.voiceoverUrl ?? null;
  const name = shot.voiceoverName ?? null;
  const boundNodeId = shot.voiceoverNodeId ?? null;
  const upload = uploadAudio
    ? (file: File) => uploadAudio(file, { kind: "voiceover", nodeId: shot.nodeId })
    : undefined;
  const persist = (uploaded: { url: string; name: string }) =>
    apply((current) =>
      updateNodeFlowTimelineShot(current, shot.nodeId, {
        voiceoverUrl: uploaded.url,
        voiceoverName: uploaded.name,
      }),
    );
  const clear = async () => {
    const saved = await apply((current) =>
      updateNodeFlowTimelineShot(current, shot.nodeId, {
        voiceoverUrl: null,
        voiceoverName: null,
        voiceoverNodeId: null,
      }),
    );
    if (!saved) setError(true);
  };
  const pickAudioNode = async (nodeId: string) => {
    if (!nodeId) return;
    setError(false);
    const saved = await apply((current) =>
      updateNodeFlowTimelineShot(current, shot.nodeId, { voiceoverNodeId: nodeId }),
    );
    if (!saved) setError(true);
  };
  const handleFile = async (file: File | undefined) => {
    if (!file || !upload) return;
    setUploading(true);
    setError(false);
    try {
      const saved = await persist(await upload(file));
      if (!saved) setError(true);
    } catch {
      setError(true);
    } finally {
      setUploading(false);
    }
  };
  return (
    <>
      <span className="nf-timeline-transition-label">{t("timeline.voiceoverLabel")}</span>
      {url || boundNodeId ? (
        <>
          <span className="nf-timeline-shot-duration" data-timeline-voiceover="true">
            {boundNodeId
              ? t("timeline.voiceoverFromNode", { title: name || t("timeline.untitledAudio") })
              : audioDisplayName(url ?? "", name)}
          </span>
          <button
            type="button"
            className="nf-timeline-transition-option"
            data-timeline-voiceover-clear="true"
            onClick={() => void clear()}
          >
            {t("timeline.removeVoiceover")}
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="nf-timeline-transition-option disabled:opacity-50"
            data-timeline-voiceover-upload="true"
            disabled={!upload || uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? t("timeline.uploading") : t("timeline.uploadVoiceover")}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            data-timeline-voiceover-upload-input="true"
            aria-label={t("timeline.uploadVoiceover")}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void handleFile(file);
            }}
          />
          {audioNodes.length > 0 && (
            <select
              className="h-[26px] max-w-[11rem] rounded-full border border-border bg-background px-2 text-xs text-foreground"
              data-timeline-voiceover-node="true"
              aria-label={t("timeline.pickVoiceoverNode")}
              value=""
              onChange={(event) => void pickAudioNode(event.target.value)}
            >
              <option value="">{t("timeline.pickVoiceoverNode")}</option>
              {audioNodes.map((node) => (
                <option key={node.nodeId} value={node.nodeId}>
                  {node.title || t("timeline.untitledAudio")}
                </option>
              ))}
            </select>
          )}
        </>
      )}
      {error && (
        <p className="nf-timeline-error" role="alert" data-timeline-voiceover-upload-error="true">
          {t("timeline.uploadFailed")}
        </p>
      )}
    </>
  );
}
