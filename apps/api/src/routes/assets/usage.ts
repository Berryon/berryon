import { Hono } from "hono";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { getCanvasStorageUsage, getStorageUsage } from "../../lib/storage-service";

export const usageRoute = new Hono().post("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

  const [assetUsage, canvasUsage] = await Promise.all([
    getStorageUsage(session.user.id),
    getCanvasStorageUsage(session.user.id),
  ]);

  return ok(c, {
    ...assetUsage,
    canvasUploadBytes: canvasUsage.canvasUploadBytes,
    canvasUploadCount: canvasUsage.canvasUploadCount,
    canvasLimitBytes: canvasUsage.canvasLimitBytes,
  });
});
