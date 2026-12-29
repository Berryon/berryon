import { zValidator } from "@hono/zod-validator";
import { audioGenerateSchema } from "@repo/shared";
import { Hono } from "hono";
import { getSessionOrMock } from "../lib/mock-session";
import { err, errors, ok } from "../lib/response";
import { generateAudio } from "../lib/tts-generation";
import "../services/types";

export {
  buildTtsFalInput,
  readWavDurationSeconds,
  resolveTtsFalEndpoint,
  TTS_FAL_BRITISH_ENDPOINT,
  TTS_FAL_ELEVENLABS_ENDPOINT,
  TTS_FAL_ENDPOINT,
  TTS_FAL_MINIMAX_ENDPOINT,
  ttsAudioExtension,
  ttsFalEndpoint,
} from "../lib/tts-generation";

export const ttsRoute = new Hono().post(
  "/generate",
  zValidator("json", audioGenerateSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const result = await generateAudio(session.user.id, c.req.valid("json"), c.var.r2Service);
    if (result.kind === "completed") return ok(c, result.result);
    if (result.kind === "pending") return ok(c, { pending: true as const }, 202);
    if (result.code === "RATE_LIMITED")
      c.header("Retry-After", String(result.details?.retryAfterSeconds));
    return err(c, result.status, result.message, result.code, undefined, result.details);
  },
);

export default ttsRoute;
