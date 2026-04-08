/**
 * Agent Action Executor (Server-side)
 * Executes generate_image actions: calls AI service, uploads to R2, deducts credits
 */

import {
  type AIModel,
  type GenerateImageAction,
  type GenerateVideoAction,
  type VideoModel,
  quoteImageCredits,
  quoteVideoCredits,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { db } from "../../db";
import { aiImages, aiUsageHistory, user } from "../../db/schema";
import { deductCredits } from "../../lib/credits-service";
import type { IAIService, IR2Service } from "../../services/types";
import {
  DEFAULT_MODEL,
  DEFAULT_VIDEO_MODEL,
  generateVideoKey,
  logUsageFailure,
} from "../ai-images/helpers";

interface ExecuteContext {
  aiService: IAIService;
  r2Service: IR2Service;
  userId: string;
  projectId: string;
  generationOverrides?: {
    imageModelId?: string;
    videoModelId?: string;
    aspectRatio?: string;
    imageSize?: string;
    numberOfImages?: number;
    videoAspectRatio?: string;
    videoDuration?: number;
  };
}

type GenerateImageSuccess = {
  success: true;
  imageUrl: string;
  imageId: string;
  width: number;
  height: number;
};

type GenerateImageFailure = {
  success: false;
  error: string;
};

export async function executeGenerateImage(
  action: GenerateImageAction,
  ctx: ExecuteContext,
): Promise<GenerateImageSuccess | GenerateImageFailure> {
  const { aiService, r2Service, userId, projectId, generationOverrides } = ctx;
  const model = (generationOverrides?.imageModelId ?? DEFAULT_MODEL) as AIModel;
  const aspectRatio = generationOverrides?.aspectRatio ?? action.aspectRatio ?? "1:1";
  const imageSize = generationOverrides?.imageSize ?? "1K";

  // Check AI service availability
  if (!aiService.isConfigured()) {
    return { success: false, error: "AI image generation is not configured" };
  }

  // Estimate credits
  const creditsRequired = quoteImageCredits({
    modelId: model,
    imageSize: imageSize as "1K",
    numberOfImages: 1,
  }).finalCredits;

  // Check user credits
  const userRecord = await db.query.user.findFirst({
    where: eq(user.id, userId),
    columns: { credits: true },
  });

  if (!userRecord || userRecord.credits < creditsRequired) {
    return { success: false, error: "Insufficient credits to generate image" };
  }

  // Generate image
  const startTime = Date.now();
  let imageData: { imageData: Buffer; width: number; height: number; mimeType: string };

  try {
    const result = await aiService.generateImages({
      prompt: action.prompt,
      model,
      aspectRatio,
      numberOfImages: 1,
    });
    imageData = result.images[0];
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Image generation failed";
    await logUsageFailure({
      userId,
      projectId,
      operation: "text-to-image",
      model,
      durationMs: Date.now() - startTime,
      errorMessage,
    });
    return { success: false, error: errorMessage };
  }

  // Upload to R2
  const imageKey = r2Service.generateImageKey(userId, projectId);
  let uploadUrl: string;

  try {
    const uploadResult = await r2Service.upload({
      key: imageKey,
      data: imageData.imageData,
      contentType: imageData.mimeType,
      metadata: { userId, projectId },
    });
    uploadUrl = uploadResult.url;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Failed to upload image";
    await logUsageFailure({
      userId,
      projectId,
      operation: "text-to-image",
      model,
      durationMs: Date.now() - startTime,
      errorMessage,
    });
    return { success: false, error: "Failed to save generated image" };
  }

  // Deduct credits and save records
  const creditsPerImage = quoteImageCredits({
    modelId: model,
    imageSize: imageSize as "1K",
    numberOfImages: 1,
  }).finalCredits;
  const durationMs = Date.now() - startTime;

  const [imageRecord] = await db.transaction(async (tx) => {
    await deductCredits(userId, creditsPerImage, "generation", { projectId, model }, tx);

    const [record] = await tx
      .insert(aiImages)
      .values({
        projectId,
        userId,
        prompt: action.prompt,
        model,
        aspectRatio,
        imageSize,
        r2Key: imageKey,
        r2Url: uploadUrl,
        width: imageData.width,
        height: imageData.height,
        fileSize: imageData.imageData.length,
        mimeType: imageData.mimeType,
        creditsUsed: creditsPerImage,
        status: "completed",
      })
      .returning();

    await tx.insert(aiUsageHistory).values({
      userId,
      projectId,
      imageId: record.id,
      operation: "text-to-image",
      model,
      provider: "vertex",
      creditsCharged: creditsPerImage,
      durationMs,
      success: true,
    });

    return [record];
  });

  return {
    success: true,
    imageUrl: uploadUrl,
    imageId: imageRecord.id,
    width: imageData.width,
    height: imageData.height,
  };
}

// --- Video Generation ---

type GenerateVideoSuccess = {
  success: true;
  videoUrl: string;
  videoId: string;
  width: number;
  height: number;
};

type GenerateVideoFailure = {
  success: false;
  error: string;
};

export async function executeGenerateVideo(
  action: GenerateVideoAction,
  ctx: ExecuteContext,
): Promise<GenerateVideoSuccess | GenerateVideoFailure> {
  const { aiService, r2Service, userId, projectId, generationOverrides } = ctx;
  const videoModel = (generationOverrides?.videoModelId ?? DEFAULT_VIDEO_MODEL) as VideoModel;
  const aspectRatio = generationOverrides?.videoAspectRatio ?? action.aspectRatio ?? "16:9";
  const duration = generationOverrides?.videoDuration ?? action.duration ?? 8;

  if (!aiService.isConfigured()) {
    return { success: false, error: "AI video generation is not configured" };
  }

  // Estimate credits
  const creditsRequired = quoteVideoCredits({
    modelId: videoModel,
    duration,
  }).finalCredits;

  // Check user credits
  const userRecord = await db.query.user.findFirst({
    where: eq(user.id, userId),
    columns: { credits: true },
  });

  if (!userRecord || userRecord.credits < creditsRequired) {
    return { success: false, error: "Insufficient credits to generate video" };
  }

  // Generate video
  const startTime = Date.now();
  let videoResult: Awaited<ReturnType<typeof aiService.generateVideo>>;

  try {
    videoResult = await aiService.generateVideo({
      prompt: action.prompt,
      aspectRatio,
      duration,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Video generation failed";
    await logUsageFailure({
      userId,
      projectId,
      operation: "text-to-video",
      model: videoModel,
      durationMs: Date.now() - startTime,
      errorMessage,
    });
    return { success: false, error: errorMessage };
  }

  // Upload to R2
  const videoKey = generateVideoKey(projectId);
  let uploadUrl: string;

  try {
    const uploadResult = await r2Service.upload({
      key: videoKey,
      data: videoResult.videoData,
      contentType: videoResult.mimeType,
      metadata: { userId, projectId },
    });
    uploadUrl = uploadResult.url;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Failed to upload video";
    await logUsageFailure({
      userId,
      projectId,
      operation: "text-to-video",
      model: videoModel,
      durationMs: Date.now() - startTime,
      errorMessage,
    });
    return { success: false, error: "Failed to save generated video" };
  }

  // Deduct credits and save records
  const width = aspectRatio === "9:16" ? 720 : 1280;
  const height = aspectRatio === "9:16" ? 1280 : 720;

  const [videoRecord] = await db.transaction(async (tx) => {
    await deductCredits(userId, creditsRequired, "video", { projectId }, tx);

    const [record] = await tx
      .insert(aiImages)
      .values({
        projectId,
        userId,
        mediaType: "video",
        prompt: action.prompt,
        model: videoModel,
        aspectRatio,
        r2Key: videoKey,
        r2Url: uploadUrl,
        width,
        height,
        fileSize: videoResult.videoData.length,
        mimeType: videoResult.mimeType,
        duration,
        creditsUsed: creditsRequired,
        status: "completed",
      })
      .returning();

    await tx.insert(aiUsageHistory).values({
      userId,
      projectId,
      imageId: record.id,
      operation: "text-to-video",
      model: videoModel,
      provider: "vertex",
      creditsCharged: creditsRequired,
      durationMs: videoResult.durationMs,
      success: true,
    });

    return [record];
  });

  return {
    success: true,
    videoUrl: uploadUrl,
    videoId: videoRecord.id,
    width,
    height,
  };
}
