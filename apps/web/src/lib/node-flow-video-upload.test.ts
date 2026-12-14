import assert from "node:assert/strict";
import test from "node:test";
import { uploadNodeFlowVideoBlob } from "./node-flow-video-upload.ts";

const film = (size: number, type: string) => ({
  blob: Object.defineProperty(new Blob(["video"], { type }), "size", { value: size }),
  filename: "film.mp4",
  width: 1920,
  height: 1080,
  durationSeconds: 120,
});

test("film export sends the original blob straight to storage with consistent metadata", async (t) => {
  const requests: RequestInit[] = [];
  const uploadUrl = "https://storage.example/film";
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    requests.push(init);
    if (input === uploadUrl) return new Response();
    const data = String(input).endsWith("/confirm")
      ? { id: "film", r2Url: "https://img.berryon.ai/assets/film.mp4" }
      : { key: "assets/owner/film", uploadUrl };
    return Response.json({ success: true, data });
  });
  for (const [type, filename, mb] of [
    ["video/mp4", "film.mp4", 78],
    ["video/webm;codecs=vp9,opus", "film.webm", 100],
  ] as const) {
    const file = film(mb * 1024 * 1024, type);
    requests.length = 0;
    const result = await uploadNodeFlowVideoBlob(file);
    assert.equal(result.assetId, "film");
    assert.equal(requests.length, 3);
    const contentType = type.split(";")[0];
    for (const request of [requests[0], requests[2]]) {
      const body = JSON.parse(String(request.body));
      assert.equal(body.contentType, contentType);
      assert.equal(body.fileSize, file.blob.size);
      assert.equal(body.filename, filename);
    }
    assert.equal(requests[1].method, "PUT");
    assert.equal(requests[1].body, file.blob);
    assert.equal(new Headers(requests[1].headers).get("content-type"), contentType);
  }
  requests.length = 0;
  await assert.rejects(uploadNodeFlowVideoBlob(film(100 * 1024 * 1024 + 1, "video/mp4")), /100MB/);
  assert.equal(requests.length, 0);
});
