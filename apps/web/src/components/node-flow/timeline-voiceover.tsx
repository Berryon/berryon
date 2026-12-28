import { MicrophoneIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import type { NodeFlowDocument } from "@repo/shared";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Shimmer } from "@/components/ui/shimmer";
import {
  audioDisplayName,
  type NodeFlowTimelineShotPlan,
  updateNodeFlowTimelineShot,
} from "@/lib/node-flow-timeline";
import type { NodeFlowTimelineAudioUpload } from "./timeline";
import type { BeginVoiceoverChange } from "./voiceover-changes";

type TimelinePatch = (
  update: (current: NodeFlowDocument) => NodeFlowDocument,
  isCurrent: () => boolean,
) => Promise<boolean>;

/**
 * Per-shot voiceover upload/clear. The injected sink owns the actual upload; persistence goes
 * through `apply`, which patches the LATEST document (never the snapshot captured at upload start),
 * so edits made while the upload was in flight can never be reverted by the upload completing.
 */
export function VoiceoverControl({
  shot,
  uploadAudio,
  beginChange,
  apply,
  audioNodes = [],
}: {
  shot: NodeFlowTimelineShotPlan;
  uploadAudio?: NodeFlowTimelineAudioUpload;
  apply: TimelinePatch;
  beginChange: BeginVoiceoverChange;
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
  const bindNode = async (voiceoverNodeId: string | null) => {
    const isCurrent = beginChange(shot.nodeId);
    setUploading(false);
    setError(false);
    const saved = await apply(
      (current) => updateNodeFlowTimelineShot(current, shot.nodeId, { voiceoverNodeId }),
      isCurrent,
    );
    if (!saved && isCurrent()) setError(true);
  };
  const handleFile = async (file: File | undefined) => {
    if (!file || !uploadAudio) return;
    const isCurrent = beginChange(shot.nodeId);
    setUploading(true);
    setError(false);
    try {
      const uploaded = await uploadAudio(file, { kind: "voiceover", nodeId: shot.nodeId });
      if (!isCurrent()) return;
      const saved = await apply(
        (current) =>
          updateNodeFlowTimelineShot(current, shot.nodeId, {
            voiceoverUrl: uploaded.url,
            voiceoverName: uploaded.name,
          }),
        isCurrent,
      );
      if (!saved && isCurrent()) setError(true);
    } catch {
      if (isCurrent()) setError(true);
    } finally {
      if (isCurrent()) setUploading(false);
    }
  };
  return (
    <div className="grid gap-2">
      <span className="flex items-center gap-2">
        <MicrophoneIcon size={16} />
        {t("timeline.voiceoverLabel")}
      </span>
      {url || boundNodeId ? (
        <>
          <span className="truncate text-xs" data-timeline-voiceover="true">
            {boundNodeId
              ? t("timeline.voiceoverFromNode", { title: name || t("timeline.untitledAudio") })
              : audioDisplayName(url ?? "", name)}
          </span>
          <Button
            size="sm"
            variant="secondary"
            type="button"
            className="rounded-xl bg-muted px-3 py-2 text-xs hover:bg-accent"
            data-timeline-voiceover-clear="true"
            onClick={() => void bindNode(null)}
          >
            {t("timeline.removeVoiceover")}
          </Button>
        </>
      ) : (
        <>
          <Button
            size="sm"
            variant="secondary"
            type="button"
            className="rounded-xl bg-muted px-3 py-2 text-xs hover:bg-accent disabled:opacity-50"
            data-timeline-voiceover-upload="true"
            disabled={!uploadAudio || uploading}
            onClick={() => inputRef.current?.click()}
          >
            <UploadSimpleIcon />
            {uploading ? (
              <Shimmer>{t("timeline.uploading")}</Shimmer>
            ) : (
              t("timeline.uploadVoiceover")
            )}
          </Button>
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
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-xl text-xs"
                  data-timeline-voiceover-node
                >
                  {t("timeline.pickVoiceoverNode")}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                collisionPadding={12}
                aria-label={t("timeline.pickVoiceoverNode")}
                className="max-h-64 overflow-y-auto rounded-2xl p-1.5"
              >
                {audioNodes.map((node) => (
                  <Button
                    key={node.nodeId}
                    data-voice-choice={node.nodeId}
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start text-xs"
                    onClick={() => void bindNode(node.nodeId)}
                  >
                    <span className="truncate">{node.title || t("timeline.untitledAudio")}</span>
                  </Button>
                ))}
              </PopoverContent>
            </Popover>
          )}
        </>
      )}
      {error && (
        <p className="text-destructive" role="alert" data-timeline-voiceover-upload-error="true">
          {t("timeline.uploadFailed")}
        </p>
      )}
    </div>
  );
}
