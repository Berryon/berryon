/**
 * AI Images Route Helpers
 * Common utilities and validation functions for AI image routes
 */

import { and, eq, isNull } from "drizzle-orm";
import type { Context } from "hono";
import { db } from "../../db";
import { aiUsageHistory, projects, user } from "../../db/schema";
import {
  AI_GENERATION_LIMIT,
  checkRateLimit,
  getAIGenerationRateLimitKey,
} from "../../lib/rate-limit";
import { err, errors } from "../../lib/response";

export const DEFAULT_MODEL = "nano-banana-2";
export const DEFAULT_VIDEO_MODEL = "seedance-2.0-fast";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
}

export interface Session {
  user: SessionUser;
}

export function getGenerationIdempotencyKey(c: Context): string | undefined {
  return c.req.header("idempotency-key");
}

/**
 * Check rate limit for AI generation
 * Returns error response if rate limited, null otherwise
 */
export function checkAIRateLimit(c: Context, userId: string) {
  const rateLimit = checkRateLimit(getAIGenerationRateLimitKey(userId), AI_GENERATION_LIMIT);
  if (rateLimit.limited) {
    return errors.tooManyRequests(c, "AI generation rate limit exceeded. Please try again later.");
  }
  return null;
}

/**
 * Verify project ownership and return project
 * Returns error response if project not found or access denied
 */
export async function verifyProjectAccess(c: Context, projectId: string, userId: string) {
  const project = await db.query.projects.findFirst({
    columns: { id: true, userId: true },
    where: and(eq(projects.id, projectId), isNull(projects.deletedAt)),
  });

  if (!project) {
    return { error: errors.notFound(c, "Project not found"), project: null };
  }

  if (project.userId !== userId) {
    return { error: errors.forbidden(c, "You don't have access to this project"), project: null };
  }

  return { error: null, project };
}

/**
 * Check if user has enough credits
 * Returns error response if insufficient, null otherwise with user record
 */
export async function checkUserCredits(
  c: Context,
  userId: string,
  creditsRequired: number,
  operationType:
    | "generate"
    | "inpaint"
    | "upscale"
    | "remove-background"
    | "decompose" = "generate",
) {
  const userRecord = await db.query.user.findFirst({
    where: eq(user.id, userId),
    columns: { credits: true },
  });

  if (!userRecord || userRecord.credits < creditsRequired) {
    const messages: Record<string, string> = {
      inpaint: "Insufficient credits to inpaint image",
      upscale: "Insufficient credits to upscale image",
      "remove-background": "Insufficient credits to remove background",
      decompose: "Insufficient credits to decompose image",
      generate: "Insufficient credits to generate image",
    };
    const message = messages[operationType] || messages.generate;
    return { error: err(c, 402, message, "INSUFFICIENT_CREDITS"), userRecord: null };
  }

  return { error: null, userRecord };
}

/**
 * Generate a unique R2 key for a video file
 */
export function generateVideoKey(projectId: string): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  return `projects/${projectId}/videos/${timestamp}-${random}.mp4`;
}

/**
 * Log AI usage to database (for failures)
 */
export async function logUsageFailure(params: {
  userId: string;
  projectId: string;
  operation: string;
  model: string;
  provider?: string;
  durationMs: number;
  errorMessage: string;
}) {
  await db.insert(aiUsageHistory).values({
    userId: params.userId,
    projectId: params.projectId,
    operation: params.operation,
    model: params.model,
    provider: params.provider || "unknown",
    creditsCharged: 0,
    durationMs: params.durationMs,
    success: false,
    errorMessage: params.errorMessage,
  });
}
