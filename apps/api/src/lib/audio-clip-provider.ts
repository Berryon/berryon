import type { AudioClipRequest } from "@repo/shared";
import { z } from "zod";
import { getActiveApimartCredentials, getFalClient } from "./media-byok-context";
import { isSelfHostLocalMediaUrl } from "./resolve-upstream-media-url";

const taskId = z.string().regex(/^[\w-]{1,160}$/);
const audioUrl = z.url({ protocol: /^https$/ }).refine((url) => !isSelfHostLocalMediaUrl(url));
const submission = z.object({
  code: z.literal(200),
  data: z.array(z.object({ status: z.literal("submitted"), task_id: taskId })).nonempty(),
});
const task = z.object({
  code: z.literal(200),
  data: z.discriminatedUnion("status", [
    z.object({ id: taskId, status: z.enum(["pending", "processing", "failed"]) }),
    z.object({
      id: taskId,
      status: z.literal("completed"),
      result: z.object({
        music: z
          .array(z.object({ audio_url: audioUrl, duration: z.number().positive().optional() }))
          .nonempty(),
      }),
    }),
  ]),
});
const clipResult = z.object({ url: audioUrl, durationSeconds: z.number().positive().nullable() });
const receipt = z.union([clipResult, z.object({ taskId })]);
type Receipt = z.infer<typeof receipt>;
const endpoint = "fal-ai/elevenlabs/sound-effects/v2";
const prefix = "audio:";

export function encodeClipReceipt(value: Receipt) {
  return prefix + JSON.stringify(value);
}

export function decodeClipReceipt(value: string): Receipt {
  if (!value.startsWith(prefix)) throw new Error("Missing audio receipt");
  return receipt.parse(JSON.parse(value.slice(prefix.length)));
}

async function musicRequest(path: string, body?: Record<string, unknown>) {
  const { baseUrl, apiKey } = getActiveApimartCredentials();
  const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/v1/music/${path}`, {
    method: body ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error("Music request failed");
  return response.json() as Promise<unknown>;
}

export async function submitClip(input: AudioClipRequest): Promise<Receipt> {
  if (input.model === "music") {
    const response = await musicRequest("generations", {
      model: "ai-music",
      version: "v6.1",
      custom: true,
      instrumental: input.instrumental,
      audio_format: "mp3",
      duration: input.durationSeconds,
      style: input.text,
      ...(!input.instrumental && { prompt: input.text, auto_lyrics: true }),
    });
    return { taskId: submission.parse(response).data[0].task_id };
  }
  const response = await getFalClient().queue.submit(endpoint, {
    input: {
      text: input.text,
      duration_seconds: input.durationSeconds,
      output_format: "mp3_44100_128",
    },
    abortSignal: AbortSignal.timeout(15000),
  });
  return { taskId: taskId.parse(response.request_id) };
}

export async function pollClip(
  input: AudioClipRequest,
  requestId: string,
): Promise<z.infer<typeof clipResult> | "waiting" | "failed"> {
  if (input.model === "music") {
    const { data } = task.parse(await musicRequest(`tasks/${requestId}`));
    if (data.id !== requestId) throw new Error("Unexpected music task");
    if (data.status !== "completed") return data.status === "failed" ? "failed" : "waiting";
    const track = data.result.music[0];
    return { url: track.audio_url, durationSeconds: track.duration ?? null };
  }
  return pollFalAudio(endpoint, requestId, input.durationSeconds);
}

export async function submitFalVoice(endpointId: string, input: Record<string, unknown>) {
  const response = await getFalClient().queue.submit(endpointId, {
    input,
    abortSignal: AbortSignal.timeout(15000),
  });
  return { taskId: taskId.parse(response.request_id) };
}

export async function pollFalAudio(
  endpointId: string,
  requestId: string,
  durationSeconds: number | null,
): Promise<z.infer<typeof clipResult> | "waiting" | "failed"> {
  const queue = getFalClient().queue;
  const options = { requestId, abortSignal: AbortSignal.timeout(15000) };
  const status = z
    .object({
      status: z.enum(["IN_QUEUE", "IN_PROGRESS", "COMPLETED"]),
      request_id: taskId,
      error: z.string().nullish(),
    })
    .parse(await queue.status(endpointId, options));
  if (status.request_id !== requestId) throw new Error("Unexpected audio task");
  if (status.status !== "COMPLETED") return "waiting";
  if (status.error) return "failed";
  const result = await queue.result(endpointId, options);
  return {
    url: z.object({ audio: z.object({ url: audioUrl }) }).parse(result.data).audio.url,
    durationSeconds,
  };
}
