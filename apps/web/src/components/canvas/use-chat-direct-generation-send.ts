import { requestCanvasSave } from "@/lib/canvas-events";
import { generateNameFromPrompt } from "@/lib/card-name-utils";
import { clampImageParamsForModel } from "@/lib/generation-params";
import { createPlaceholderShape } from "@/lib/image-assets";
import { useAgentStore } from "@/stores/use-agent-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { Editor } from "tldraw";
import type { SerializedComposerDocument } from "./chat-composer-document";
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
  const imageWidth = useAgentStore((state) => state.directImageWidth);
  const imageHeight = useAgentStore((state) => state.directImageHeight);
  const midjourneyOptions = useAgentStore((state) => state.directMidjourneyOptions);
  const videoAspectRatio = useAgentStore((state) => state.directVideoAspectRatio);
  const videoDuration = useAgentStore((state) => state.directVideoDuration);
  const videoResolution = useAgentStore((state) => state.directVideoResolution);
  const addMessageSegments = useAgentStore((state) => state.addMessageSegments);
  const addMessage = useAgentStore((state) => state.addMessage);
  const addGenerationTask = useAgentStore((state) => state.addGenerationTaskToLastAssistant);
  const submitImageTask = useGenerationTaskStore((state) => state.submitImageTask);
  const submitVideoTask = useGenerationTaskStore((state) => state.submitVideoTask);
  const bindTask = useGenerationTaskStore((state) => state.bindTask);
  const { t } = useTranslation("canvas");

  return useCallback(
    async (snapshot: SerializedComposerDocument) => {
      if (!projectId || !editor) return false;
      const prompt = extractGenerationPrompt(snapshot.content);
      if (!prompt) return false;

      const referenceImages = extractGenerationReferenceUrls(snapshot.references);
      const isVideo = mode === "generate-video";
      const mediaType = isVideo ? "video" : "image";
      const textSegments = snapshot.content.filter((segment) => segment.type === "text");
      const text = textSegments
        .map((segment) => (segment.type === "text" ? segment.content : ""))
        .join("")
        .trim();
      const userSegments: Array<
        { type: "text"; content: string } | { type: "references"; items: unknown[] }
      > = [];

      if (textSegments.length > 0) userSegments.push({ type: "text", content: text });
      if (snapshot.references.length > 0) {
        userSegments.push({
          type: "references",
          items: snapshot.references.map((reference, index) => ({
            id: `composer:${reference.id}`,
            source: "attached",
            mediaType: "image",
            url: reference.uploadedUrl || reference.url,
            label: reference.label || `Reference ${index + 1}`,
          })),
        });
      }

      try {
        let task:
          | Awaited<ReturnType<typeof submitImageTask>>
          | Awaited<ReturnType<typeof submitVideoTask>>;
        if (isVideo) {
          const referenceLimit = videoModel.maxReferenceImages ?? 1;
          const limitedReferences = referenceImages.slice(0, referenceLimit);
          if (limitedReferences.length < referenceImages.length) {
            toast.info(t("actionBar.videoReferenceImagesTruncated", { count: referenceLimit }));
          }
          task = await submitVideoTask({
            projectId,
            prompt,
            model: videoModel.id,
            aspectRatio: videoAspectRatio,
            duration: videoDuration,
            videoInputMode: limitedReferences.length > 0 ? "reference" : "first-frame",
            referenceImages: limitedReferences.length > 0 ? limitedReferences : undefined,
            resolution: videoResolution,
            moodboardId: moodboardId ?? undefined,
          });
        } else {
          const clamped = clampImageParamsForModel(imageModel, {
            aspectRatio: imageAspectRatio,
            imageSize,
            numberOfImages: imageCount,
            quality: imageQuality,
            width: imageWidth,
            height: imageHeight,
            midjourneyOptions,
          });
          task = await submitImageTask({
            projectId,
            prompt,
            model: imageModel.id,
            aspectRatio: clamped.aspectRatio,
            imageSize: clamped.imageSize,
            numberOfImages: clamped.numberOfImages,
            quality: clamped.quality,
            width: clamped.width,
            height: clamped.height,
            midjourneyOptions: clamped.midjourneyOptions,
            referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
            moodboardId: moodboardId ?? undefined,
          });
        }

        const aspectRatio = isVideo ? videoAspectRatio : imageAspectRatio;
        const model = isVideo ? videoModel : imageModel;
        const name = generateNameFromPrompt(prompt, t("actionBar.imageCardName"));
        const shapeId = createPlaceholderShape(editor, {
          taskId: task.id,
          aspectRatio,
          modelId: model.id,
          modelName: model.name,
          prompt,
          imageSize,
          mediaType,
          name,
        });
        bindTask(task, shapeId);
        requestCanvasSave();

        addMessageSegments("user", userSegments as never);
        addMessage("assistant", "");
        addGenerationTask({
          taskId: task.id,
          mediaType,
          status: task.status,
          prompt,
          aspectRatio,
          name,
        });
        return true;
      } catch (error) {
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
      imageCount,
      imageHeight,
      imageModel,
      imageQuality,
      imageSize,
      imageWidth,
      midjourneyOptions,
      mode,
      moodboardId,
      projectId,
      submitImageTask,
      submitVideoTask,
      t,
      videoAspectRatio,
      videoDuration,
      videoModel,
      videoResolution,
    ],
  );
}
