import { afterEach, expect, it, vi } from "vitest";
import { decodeClipReceipt, encodeClipReceipt, pollClip, submitClip } from "./audio-clip-provider";

const music = {
  model: "music",
  text: "Warm piano",
  instrumental: true,
  durationSeconds: 30,
  approvedMicroUsd: 75000,
  requestKey: "a",
} as const;
const taskId = "task_01M24YMN4EV04M84R5QYM77R1E";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("requests a timed instrumental and accepts only the submitted task", async () => {
  vi.stubEnv("APIMART_API_KEY", "test");
  const transport = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({ code: 200, data: [{ task_id: taskId, status: "submitted" }] }),
    )
    .mockResolvedValueOnce(
      Response.json({ code: 200, data: { id: "another", status: "processing" } }),
    )
    .mockResolvedValueOnce(Response.json({ code: 200, data: { id: taskId, status: "failed" } }));
  vi.stubGlobal("fetch", transport);
  const receipt = await submitClip(music);
  expect(decodeClipReceipt(encodeClipReceipt(receipt))).toEqual({ taskId });
  expect(JSON.parse(String(transport.mock.calls[0][1]?.body))).toEqual({
    model: "ai-music",
    version: "v6.1",
    custom: true,
    instrumental: true,
    style: "Warm piano",
    duration: 30,
    audio_format: "mp3",
  });
  await expect(pollClip(music, taskId)).rejects.toThrow("Unexpected");
  expect(await pollClip(music, taskId)).toBe("failed");
  expect(() => decodeClipReceipt('audio:{"url":"file:///tmp/a","durationSeconds":1}')).toThrow();
});

it("queues a duration-controlled effect and retrieves the documented fal file", async () => {
  vi.stubEnv("FAL_KEY", "test");
  const input = {
    model: "effect",
    text: "Spacious braam suitable for high-impact movie trailer moments",
    durationSeconds: 5,
    approvedMicroUsd: 12000,
    requestKey: "b",
  } as const;
  const request_id = "764cabcf-b745-4b3e-ae38-1200304cf45b";
  const url = "https://v3.fal.media/files/lion/WgnO-jy6WduosuG_Ibobx_sound_effect.mp3";
  const transport = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ request_id }))
    .mockResolvedValueOnce(Response.json({ status: "IN_QUEUE", request_id }))
    .mockResolvedValueOnce(Response.json({ status: "COMPLETED", request_id }))
    .mockResolvedValueOnce(Response.json({ audio: { url } }));
  vi.stubGlobal("fetch", transport);
  expect(await submitClip(input)).toEqual({ taskId: request_id });
  expect(JSON.parse(String(transport.mock.calls[0][1]?.body))).toMatchObject({
    text: input.text,
    duration_seconds: 5,
  });
  expect(await pollClip(input, request_id)).toBe("waiting");
  expect(await pollClip(input, request_id)).toEqual({ url, durationSeconds: 5 });
});
