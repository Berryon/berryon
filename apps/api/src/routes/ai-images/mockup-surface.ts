import { isDesktopCloud } from "../../lib/desktop-cloud-session";
/**
 * POST /api/ai-images/mockup-surface prepares depth and subject alpha for WebGL decal projection.
 * A configured key enables fal.ai Depth Anything V2 and Bria. Otherwise the client handles fallback.
 */

import { zValidator } from "@hono/zod-validator";
import {
  MAX_UPLOAD_SIZE,
  type MockupSurfaceResponse,
  mockupSurfaceRequestSchema,
  mockupSurfaceResponseSchema,
} from "@repo/shared";
import { Hono } from "hono";
import sharp from "sharp";
import { isAgentRunBalanceBlocked } from "../../lib/agent-run-billing";
import { getByokOverridesForUser } from "../../lib/byok-store";
import { isFalConfigured } from "../../lib/fal-ai";
import { downloadFalFile } from "../../lib/fal-ai-utils";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { getFalClient, runWithUserMediaByok } from "../../lib/media-byok-context";
import { assertMediaResourceAccess, mediaResourceKey } from "../../lib/media-resource-access";
import { getSessionOrMock } from "../../lib/mock-session";
import { readR2Bytes } from "../../lib/r2";
import { resolveUpstreamFalMediaUrl } from "../../lib/resolve-upstream-media-url";
import { err, errors, ok } from "../../lib/response";
import { isSelfHostMode } from "../../lib/self-host-mode";
import { readUprightImageSize } from "../agent/pin-locator";
import { checkAIRateLimit, verifyProjectAccess } from "./helpers";

const SURFACE_MAP_MAX_EDGE = 512;
const FAL_DEPTH_ENDPOINT = "fal-ai/image-preprocessors/depth-anything/v2";
const FAL_FOREGROUND_ENDPOINT = "fal-ai/bria/background/remove";
const SURFACE_TIMEOUT_MS = 25_000;
const CACHE_LIMIT = 64;

const surfaceCache = new Map<string, MockupSurfaceResponse>();

function setCachedSurface(key: string, value: MockupSurfaceResponse) {
  if (surfaceCache.size >= CACHE_LIMIT) {
    const oldest = surfaceCache.keys().next().value;
    if (oldest) surfaceCache.delete(oldest);
  }
  surfaceCache.set(key, value);
}

async function fetchDepthMapDataUrl(imageUrl: string): Promise<string | null> {
  try {
    const result = await getFalClient().subscribe(
      FAL_DEPTH_ENDPOINT as never,
      {
        input: { image_url: imageUrl },
        timeout: SURFACE_TIMEOUT_MS,
      } as never,
    );
    const data = result.data as { image?: { url?: string } };
    const url = data?.image?.url;
    if (!url) return null;
    const response = await downloadFalFile(url, "mockup-depth");
    if (!response.ok) return null;
    const raw = Buffer.from(await response.arrayBuffer());
    const normalized = await sharp(raw)
      .resize({
        width: SURFACE_MAP_MAX_EDGE,
        height: SURFACE_MAP_MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .grayscale()
      .normalize()
      .png({ compressionLevel: 7 })
      .toBuffer();
    return `data:image/png;base64,${normalized.toString("base64")}`;
  } catch (error) {
    console.warn("[mockup-surface] Depth map generation failed; using fallback", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

async function fetchForegroundAlphaDataUrl(imageUrl: string): Promise<string | null> {
  try {
    const result = await getFalClient().subscribe(
      FAL_FOREGROUND_ENDPOINT as never,
      {
        input: { image_url: imageUrl },
        timeout: SURFACE_TIMEOUT_MS,
      } as never,
    );
    const data = result.data as { image?: { url?: string } };
    const url = data?.image?.url;
    if (!url) return null;
    const response = await downloadFalFile(url, "mockup-foreground");
    if (!response.ok) return null;
    const raw = Buffer.from(await response.arrayBuffer());
    const alpha = await sharp(raw)
      .resize({
        width: SURFACE_MAP_MAX_EDGE,
        height: SURFACE_MAP_MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .ensureAlpha()
      .extractChannel(3)
      .png({ compressionLevel: 7 })
      .toBuffer();
    return `data:image/png;base64,${alpha.toString("base64")}`;
  } catch (error) {
    console.warn("[mockup-surface] Foreground mask generation failed; using fallback", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

const mockupSurfaceRoute = new Hono().post(
  "/",
  zValidator("json", mockupSurfaceRequestSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) return rateLimitError;

    const data = c.req.valid("json");

    const projectCheck = await verifyProjectAccess(c, data.projectId, session.user.id);
    if (projectCheck.error) return projectCheck.error;

    try {
      await assertMediaResourceAccess(session.user.id, [data.imageUrl]);
    } catch (error) {
      if (error instanceof GenerationTaskSubmissionError) {
        return err(c, error.status, error.message, error.code);
      }
      return errors.forbidden(c, "Media resource is not accessible");
    }

    const key = mediaResourceKey(data.imageUrl);
    const cached = surfaceCache.get(key);
    if (cached) {
      return ok(c, cached);
    }

    let width = 1024;
    let height = 1024;
    let bytes: Buffer | undefined;
    try {
      bytes = await readR2Bytes(key, MAX_UPLOAD_SIZE);
      const size = await readUprightImageSize(bytes);
      width = size.width;
      height = size.height;
    } catch (error) {
      console.warn("[mockup-surface] Unable to read image bytes for dimensions", {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    if (isDesktopCloud())
      return err(
        c,
        503,
        "This feature is unavailable on Berryon Cloud",
        "CLOUD_FEATURE_UNAVAILABLE",
      );
    const user = await getByokOverridesForUser(session.user.id);
    const [depthMapDataUrl, foregroundAlphaDataUrl] = await runWithUserMediaByok(user, async () => {
      if (!isFalConfigured()) return [null, null] as const;
      if (!isSelfHostMode() && (await isAgentRunBalanceBlocked(session.user.id))) {
        return [null, null] as const;
      }
      const imageUrl = await resolveUpstreamFalMediaUrl(data.imageUrl, "image", bytes).catch(
        () => null,
      );
      if (!imageUrl) return [null, null] as const;
      return Promise.all([fetchDepthMapDataUrl(imageUrl), fetchForegroundAlphaDataUrl(imageUrl)]);
    });

    const response = mockupSurfaceResponseSchema.parse({
      depthMapDataUrl,
      foregroundAlphaDataUrl,
      width,
      height,
      mode: depthMapDataUrl ? "ai-depth" : "client-fallback",
    });

    if (depthMapDataUrl || foregroundAlphaDataUrl) {
      setCachedSurface(key, response);
    }

    return ok(c, response);
  },
);

export default mockupSurfaceRoute;
