import {
  buildComposerReferenceContent,
  serializeComposerDocument,
} from "@/components/canvas/chat-composer-document";
import { writeDirectGenerationPreferences } from "@/stores/agent-direct-generation-preferences";
import { useAgentStore } from "@/stores/use-agent-store";
import { clampVideoParamsForModel, type PendingGenerationDraft } from "./generation-params";
import { isVideoModelIdAvailable, resolveVideoModelConfig } from "./video-model-catalog";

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
  { params, mode, referenceImages }: PendingGenerationDraft,
) {
  if (mode === "agent") {
    useAgentStore.getState().setChatComposerMode("agent", projectId);
    return;
  }
  const videoModel =
    resolveVideoModelConfig(params.currentVideoModel.id) ?? params.currentVideoModel;
  const videoAvailable = isVideoModelIdAvailable(videoModel.id);
  const clampedVideo = videoAvailable
    ? clampVideoParamsForModel(videoModel, {
        referenceCount: referenceImages?.length,
        videoAspectRatio: params.videoAspectRatio,
        videoInputMode: params.videoInputMode,
        videoDuration: params.videoDuration,
        videoResolution: params.videoResolution,
      })
    : {
        videoAspectRatio: params.videoAspectRatio,
        videoInputMode: params.videoInputMode,
        videoDuration: params.videoDuration,
        videoResolution: params.videoResolution,
      };
  useAgentStore.setState({
    directImageModel: params.currentModel,
    directVideoModel: videoModel,
    directImageAspectRatio: params.aspectRatio,
    directImageSize: params.imageSize,
    directImageCount: params.numberOfImages,
    directImageQuality: params.quality,
    directImageWidth: params.width,
    directImageHeight: params.height,
    directMidjourneyOptions: params.midjourneyOptions,
    directVideoAspectRatio: clampedVideo.videoAspectRatio,
    directVideoDuration: clampedVideo.videoDuration,
    directVideoResolution: clampedVideo.videoResolution,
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
      modelId: videoModel.id,
      videoAspectRatio: clampedVideo.videoAspectRatio,
      videoDuration: clampedVideo.videoDuration,
      videoResolution: clampedVideo.videoResolution,
      videoInputMode: params.videoInputMode === undefined ? undefined : clampedVideo.videoInputMode,
    },
  });
}
