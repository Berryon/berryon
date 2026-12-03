import {
  buildComposerReferenceContent,
  serializeComposerDocument,
} from "@/components/canvas/chat-composer-document";
import { writeDirectGenerationPreferences } from "@/stores/agent-direct-generation-preferences";
import { useAgentStore } from "@/stores/use-agent-store";
import type { PendingGenerationDraft } from "./generation-params";

export function createHomeComposerDocument(
  draft: PendingGenerationDraft,
  label: (index: number) => string,
) {
  const references = (draft.referenceImages ?? []).map((url, index) => ({
    id: `home-reference-${index}`,
    url,
    uploadedUrl: url,
    label: label(index + 1),
    pending: false,
    uploadState: "ready" as const,
  }));
  return serializeComposerDocument({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          ...(draft.skill ? [{ type: "composerSkill", attrs: draft.skill }] : []),
          ...buildComposerReferenceContent(references),
          ...(draft.prompt ? [{ type: "text", text: draft.prompt }] : []),
        ],
      },
    ],
  });
}

// A quoted replay is bound to the same server-side submission ID. Leave user edits alone.
export function shouldRestoreQuotedSubmission(
  draft: PendingGenerationDraft,
  current: ReturnType<typeof serializeComposerDocument>,
) {
  if (
    draft.autoSubmit !== false ||
    draft.mode !== "agent" ||
    !draft.skill ||
    !draft.homeSubmission?.quoteToken
  )
    return false;
  if (!current.content.length) return true;
  const text = current.content
    .flatMap((part) => (part.type === "text" ? [part.content] : []))
    .join("")
    .trim();
  return (
    current.skill?.skillId === draft.skill?.skillId &&
    !current.pins.length &&
    text === draft.prompt.trim() &&
    JSON.stringify(current.references.map((ref) => ref.uploadedUrl || ref.url)) ===
      JSON.stringify(draft.referenceImages ?? [])
  );
}

export function restoreHomeGenerationPreferences(
  projectId: string,
  { params, mode }: PendingGenerationDraft,
) {
  if (mode === "agent") {
    useAgentStore.getState().setChatComposerMode("agent", projectId);
    return;
  }
  useAgentStore.setState({
    directImageModel: params.currentModel,
    directVideoModel: params.currentVideoModel,
    directImageAspectRatio: params.aspectRatio,
    directImageSize: params.imageSize,
    directImageCount: params.numberOfImages,
    directImageQuality: params.quality,
    directImageWidth: params.width,
    directImageHeight: params.height,
    directMidjourneyOptions: params.midjourneyOptions,
    directVideoAspectRatio: params.videoAspectRatio,
    directVideoDuration: params.videoDuration,
    directVideoResolution: params.videoResolution,
    directVideoInputMode: params.videoInputMode,
  });
  useAgentStore
    .getState()
    .setChatComposerMode(
      params.mediaMode === "video" ? "generate-video" : "generate-image",
      projectId,
    );
  writeDirectGenerationPreferences(projectId, {
    image: {
      modelId: params.currentModel.id,
      aspectRatio: params.aspectRatio,
      imageSize: params.imageSize,
      numberOfImages: params.numberOfImages,
      quality: params.quality,
      width: params.width,
      height: params.height,
      midjourneyOptions: params.midjourneyOptions,
    },
    video: {
      modelId: params.currentVideoModel.id,
      videoAspectRatio: params.videoAspectRatio,
      videoDuration: params.videoDuration,
      videoResolution: params.videoResolution,
      videoInputMode: params.videoInputMode,
    },
  });
}
