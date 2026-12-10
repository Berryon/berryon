import type { AgentMessageSegment, GenerationTaskSummary } from "@repo/shared";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { Editor } from "tldraw";
import { normalizeAspectRatio } from "@/lib/aspect-ratio";
import { requestCanvasSave } from "@/lib/canvas-events";
import { generateNameFromPrompt } from "@/lib/card-name-utils";
import {
  clampCanvasVideoAspectRatio,
  clampImageParamsForModel,
  getVideoInputReferenceLimit,
  getVideoRequestResolution,
} from "@/lib/generation-params";
import {
  createPlaceholderShape,
  findNonOverlappingPosition,
  getPlaceholderDimensions,
  getVideoPlaceholderDimensions,
} from "@/lib/image-assets";
import { buildKlingLongImageFields } from "@/lib/kling-long-image-request";
import { klingLongImagePlaceholderSize } from "@/lib/placeholder-layout";
import { useAgentStore } from "@/stores/use-agent-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { type SerializedComposerDocument, trimComposerContent } from "./chat-composer-document";
import { extractGenerationPrompt, extractGenerationReferenceUrls } from "./chat-generation-prompt";

interface UseChatDirectGenerationSendOptions {
  editor: Editor | null;
  projectId: string | null;
  moodboardId: string | null;
}

export function useChatDirectGenerationSend({
  editor,
  projectId,
  moodboardId,
}: UseChatDirectGenerationSendOptions) {
  const mode = useAgentStore((state) => state.chatComposerMode);
  const imageModel = useAgentStore((state) => state.directImageModel);
  const videoModel = useAgentStore((state) => state.directVideoModel);
  const imageAspectRatio = useAgentStore((state) => state.directImageAspectRatio);
  const imageSize = useAgentStore((state) => state.directImageSize);
  const imageCount = useAgentStore((state) => state.directImageCount);
  const imageQuality = useAgentStore((state) => state.directImageQuality);
  const imageBackground = useAgentStore((state) => state.directImageBackground);
  const imageWidth = useAgentStore((state) => state.directImageWidth);
  const imageHeight = useAgentStore((state) => state.directImageHeight);
  const midjourneyOptions = useAgentStore((state) => state.directMidjourneyOptions);
  const longImageSkill = useAgentStore((state) => state.directLongImageSkill);
  const longImageLength = useAgentStore((state) => state.directLongImageLength);
  const webpageSingleRole = useAgentStore((state) => state.directWebpageRole);
  const videoAspectRatio = useAgentStore((state) => state.directVideoAspectRatio);
  const preferredVideoInputMode = useAgentStore((state) => state.directVideoInputMode);
  const videoDuration = useAgentStore((state) => state.directVideoDuration);
  const videoResolution = useAgentStore((state) => state.directVideoResolution);
  const addMessageSegments = useAgentStore((state) => state.addMessageSegments);
  const addMessage = useAgentStore((state) => state.addMessage);
  const removeMessage = useAgentStore((state) => state.removeMessage);
  const requestChatScrollToBottom = useAgentStore((state) => state.requestChatScrollToBottom);
  const addGenerationTask = useAgentStore((state) => state.addGenerationTaskToLastAssistant);
  const submitImageTask = useGenerationTaskStore((state) => state.submitImageTask);
  const submitVideoTask = useGenerationTaskStore((state) => state.submitVideoTask);
  const bindTask = useGenerationTaskStore((state) => state.bindTask);
  const { t } = useTranslation("canvas");

  return useCallback(
    async (snapshot: SerializedComposerDocument) => {
      if (!projectId || !editor || snapshot.content.some((segment) => segment.type === "skill"))
        return false;
      const prompt = extractGenerationPrompt(snapshot.content);
      if (!prompt) return false;

      const referenceImages = extractGenerationReferenceUrls(snapshot.references);
      const isVideo = mode === "generate-video";
      const longImageFields =
        !isVideo && imageModel.longImage
          ? buildKlingLongImageFields({
              prompt,
              imageSize,
              skill: longImageSkill,
              length: longImageLength,
              singleRole: webpageSingleRole,
              referenceImages,
            })
          : null;
      if (longImageFields && !longImageFields.ok) {
        toast.error(longImageFields.message);
        return false;
      }
      const referenceLimit = imageModel.longImage
        ? longImageSkill === "webpage"
          ? 2
          : 3
        : imageModel.maxReferenceImages;
      if (!isVideo && referenceLimit !== undefined && referenceImages.length > referenceLimit) {
        toast.error(t("chat.referenceLimit", { count: referenceLimit }));
        return false;
      }
      const mediaType = isVideo ? "video" : "image";
      const userSegments: AgentMessageSegment[] = trimComposerContent(snapshot.content)
        .flatMap((segment) =>
          segment.type === "skill" || segment.type === "pins" ? [] : [segment],
        )
        .map((segment): AgentMessageSegment => {
          if (segment.type === "text") return segment;
          return {
            type: "references",
            items: segment.items.map((item) => ({
              id: `composer:${item.id}`,
              source: "attached",
              mediaType: "image",
              url: item.url,
              label: item.label,
            })),
          };
        });

      const userMessageId = addMessageSegments("user", userSegments, mediaType);
      requestChatScrollToBottom();

      let task: GenerationTaskSummary | undefined;
      const clamped = clampImageParamsForModel(imageModel, {
        aspectRatio: imageAspectRatio,
        imageSize,
        numberOfImages: imageCount,
        quality: imageQuality,
        background: imageBackground,
        width: imageWidth,
        height: imageHeight,
        midjourneyOptions,
      });
      try {
        if (isVideo) {
          const videoInputMode =
            preferredVideoInputMode ?? (referenceImages.length > 0 ? "reference" : "first-frame");
          const referenceLimit = getVideoInputReferenceLimit(videoModel, videoInputMode);
          const limitedReferences = referenceImages.slice(0, referenceLimit);
          if (limitedReferences.length < referenceImages.length) {
            toast.info(t("actionBar.videoReferenceImagesTruncated", { count: referenceLimit }));
          }
          if (videoInputMode === "start-end" && limitedReferences.length < 2)
            throw new Error(t("actionBar.startEndFramesRequired"));
          task = await submitVideoTask({
            projectId,
            prompt,
            model: videoModel.id,
            aspectRatio: clampCanvasVideoAspectRatio({
              modelId: videoModel.id,
              videoInputMode,
              referenceCount: limitedReferences.length,
              aspectRatio: videoAspectRatio,
            }),
            duration: videoDuration,
            videoInputMode,
            referenceImages:
              videoInputMode !== "start-end" && limitedReferences.length > 0
                ? limitedReferences
                : undefined,
            startImage: videoInputMode === "start-end" ? limitedReferences[0] : undefined,
            endImage: videoInputMode === "start-end" ? limitedReferences[1] : undefined,
            resolution: getVideoRequestResolution(videoModel, videoResolution),
            moodboardId: moodboardId ?? undefined,
          });
        } else {
          task = await submitImageTask({
            projectId,
            prompt,
            model: imageModel.id,
            aspectRatio: clamped.aspectRatio,
            imageSize: clamped.imageSize,
            numberOfImages: clamped.numberOfImages,
            quality: clamped.quality,
            background:
              imageModel.supportsBackground && clamped.background && clamped.background !== "auto"
                ? clamped.background
                : undefined,
            width: clamped.width,
            height: clamped.height,
            midjourneyOptions: clamped.midjourneyOptions,
            referenceImages: longImageFields?.ok
              ? longImageFields.referenceImages
              : referenceImages.length > 0
                ? referenceImages
                : undefined,
            longImage: longImageFields?.ok ? longImageFields.longImage : undefined,
            moodboardId: imageModel.longImage ? undefined : (moodboardId ?? undefined),
          });
        }

        if (useAgentStore.getState().activeProjectId !== projectId) return true;
        const aspectRatio = isVideo ? videoAspectRatio : clamped.aspectRatio;
        const model = isVideo ? videoModel : imageModel;
        const name = generateNameFromPrompt(prompt, t("actionBar.imageCardName"));
        // The task already exists. Keep its chat card even if canvas rendering fails.
        addMessage("assistant", "", mediaType);
        addGenerationTask({
          taskId: task.id,
          mediaType,
          status: task.status,
          prompt,
          aspectRatio,
          name,
        });
        const geometry =
          !isVideo && imageModel.supportsCustomDimensions && clamped.width && clamped.height
            ? normalizeAspectRatio(`${clamped.width}:${clamped.height}`)
            : aspectRatio;
        const count = isVideo ? 1 : clamped.numberOfImages;
        const dimensions = isVideo
          ? getVideoPlaceholderDimensions(geometry)
          : imageModel.longImage
            ? klingLongImagePlaceholderSize(longImageSkill, longImageLength)
            : getPlaceholderDimensions(geometry);
        const position = findNonOverlappingPosition(
          editor,
          [],
          dimensions.width,
          dimensions.height,
        );
        for (let outputIndex = 0; outputIndex < count; outputIndex++) {
          const shapeId = createPlaceholderShape(editor, {
            taskId: task.id,
            outputIndex,
            aspectRatio: geometry,
            modelId: model.id,
            modelName: imageModel.longImage ? t("modelNames.klingV4LongImage") : model.name,
            displaySize: imageModel.longImage
              ? klingLongImagePlaceholderSize(longImageSkill, longImageLength)
              : undefined,
            prompt,
            imageSize: clamped.imageSize,
            mediaType,
            name,
            quality: clamped.quality,
            requestedWidth: clamped.width,
            requestedHeight: clamped.height,
            midjourneyOptions: clamped.midjourneyOptions,
            duration: isVideo ? videoDuration : undefined,
            resolution: isVideo ? videoResolution : undefined,
            position: {
              x: position.x + outputIndex * (dimensions.width + 20),
              y: position.y + dimensions.height / 2,
              anchorLeft: true,
            },
          });
          bindTask(task, shapeId);
        }
        requestCanvasSave();

        return true;
      } catch (error) {
        if (task) {
          requestCanvasSave();
          toast.error(t("errors.generationCanvasFailed"));
          return true; // Accepted tasks must never be resubmitted as a canvas-repair retry.
        }
        removeMessage(userMessageId);
        console.error("Failed direct generation:", error);
        toast.error(error instanceof Error ? error.message : t("actionBar.generateFailed"));
        return false;
      }
    },
    [
      addGenerationTask,
      addMessage,
      addMessageSegments,
      bindTask,
      editor,
      imageAspectRatio,
      imageBackground,
      imageCount,
      imageHeight,
      imageModel,
      imageQuality,
      imageSize,
      imageWidth,
      longImageLength,
      longImageSkill,
      midjourneyOptions,
      mode,
      moodboardId,
      projectId,
      removeMessage,
      requestChatScrollToBottom,
      submitImageTask,
      submitVideoTask,
      t,
      webpageSingleRole,
      videoAspectRatio,
      preferredVideoInputMode,
      videoDuration,
      videoModel,
      videoResolution,
    ],
  );
}
