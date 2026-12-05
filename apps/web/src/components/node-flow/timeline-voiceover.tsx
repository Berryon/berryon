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
}: {
  shot: NodeFlowTimelineShotPlan;
  uploadAudio?: NodeFlowTimelineAudioUpload;
  apply: TimelinePatch;
}) {
  const { t } = useTranslation("nodeFlow");
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(false);
  const url = shot.voiceoverUrl ?? null;
  const name = shot.voiceoverName ?? null;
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
      }),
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
      {url ? (
        <>
          <span className="nf-timeline-shot-duration" data-timeline-voiceover="true">
            {audioDisplayName(url, name)}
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
