import { createHash, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { env } from "../env";
import { MAX_CONTROL_BODY_BYTES, parseHostAllowlist } from "../lib/internal-media/policy";
import {
  type InternalMediaDeps,
  internalMediaErrorStatus,
  processLogoPreview,
  processMaterializeRequest,
  processReviewPreview,
} from "../lib/internal-media/processor";
import { processSvgMaterialization } from "../lib/internal-media/svg";
import { FFMPEG_BINARY } from "../lib/internal-media/video-cover";
import { FFPROBE_BINARY } from "../lib/internal-media/video-probe";
import { appLogger } from "../lib/logger";
import { isR2Configured } from "../lib/r2";

function constantTimeTokenMatch(provided: string, expected: string): boolean {
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = header.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

export function createInternalMediaRoute(
  options: { getServiceToken?: () => string | undefined; deps?: InternalMediaDeps } = {},
) {
  const getToken = options.getServiceToken ?? (() => env.GENERATION_RUNTIME_SERVICE_TOKEN);
  const route = new Hono();

  route.use(
    "*",
    bodyLimit({
      maxSize: MAX_CONTROL_BODY_BYTES,
      onError: (c) => c.json({ error: "request body is too large" }, 413),
    }),
  );

  route.use("*", async (c, next) => {
    const expected = getToken();
    if (!expected || expected.length < 32) {
      return c.json({ error: "internal media service is not configured" }, 503);
    }
    const provided = bearerToken(c.req.header("authorization"));
    if (!provided || !constantTimeTokenMatch(provided, expected)) {
      return c.json({ error: "unauthorized" }, 401);
    }
    await next();
  });

  route.get("/health", (c) =>
    c.json({
      ok: true,
      ffmpeg: existsSync(FFMPEG_BINARY),
      ffprobe: existsSync(FFPROBE_BINARY),
      r2: isR2Configured(),
    }),
  );

  const resolveDeps = (): InternalMediaDeps => ({
    allowlist: parseHostAllowlist(process.env.MEDIA_SOURCE_ALLOWLIST),
    ...options.deps,
  });

  route.post("/review-preview", async (c) => {
    try {
      const input = await c.req.json();
      const jpeg = await processReviewPreview(input, resolveDeps());
      return new Response(new Uint8Array(jpeg), {
        status: 200,
        headers: {
          "content-type": "image/jpeg",
          "content-length": String(jpeg.byteLength),
          "cache-control": "no-store",
        },
      });
    } catch (error) {
      const status = internalMediaErrorStatus(error);
      appLogger.warn(
        {
          event: "internal_media_review_preview_failed",
          status,
          errorClass: error instanceof Error ? error.name : "UnknownError",
        },
        "internal media review-preview failed",
      );
      return c.json(
        { error: error instanceof Error ? error.message : "review preview failed" },
        status,
      );
    }
  });

  route.post("/preview-logo", async (c) => {
    try {
      const input = await c.req.json();
      const { jpeg, sha256 } = await processLogoPreview(input, resolveDeps());
      return new Response(new Uint8Array(jpeg), {
        status: 200,
        headers: {
          "content-type": "image/jpeg",
          "content-length": String(jpeg.byteLength),
          "x-reviewed-sha256": sha256,
          "cache-control": "no-store",
        },
      });
    } catch (error) {
      const status = internalMediaErrorStatus(error);
      appLogger.warn(
        {
          event: "internal_media_preview_logo_failed",
          status,
          errorClass: error instanceof Error ? error.name : "UnknownError",
        },
        "internal media preview-logo failed",
      );
      return c.json(
        { error: error instanceof Error ? error.message : "logo preview failed" },
        status,
      );
    }
  });

  route.post("/materialize-svg", async (c) => {
    try {
      return c.json(await processSvgMaterialization(await c.req.json(), resolveDeps()));
    } catch (error) {
      const status = internalMediaErrorStatus(error);
      appLogger.warn(
        {
          event: "internal_media_svg_failed",
          status,
          errorClass: error instanceof Error ? error.name : "UnknownError",
        },
        "SVG materialization failed",
      );
      return c.json({ error: "SVG materialization failed" }, status);
    }
  });

  route.post("/materialize", async (c) => {
    try {
      const input = await c.req.json();
      const result = await processMaterializeRequest(input, resolveDeps());
      return c.json(result, 200);
    } catch (error) {
      const status = internalMediaErrorStatus(error);
      appLogger.warn(
        {
          event: "internal_media_materialize_failed",
          status,
          errorClass: error instanceof Error ? error.name : "UnknownError",
        },
        "internal media materialize failed",
      );
      return c.json(
        { error: error instanceof Error ? error.message : "materialize failed" },
        status,
      );
    }
  });

  return route;
}

export const internalMediaRoute = createInternalMediaRoute();
