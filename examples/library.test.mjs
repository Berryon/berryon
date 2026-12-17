import assert from "node:assert/strict";
import test from "node:test";
import { library } from "./demo/library.js";
import orbit from "./projects/orbit.json" with { type: "json" };

const origin = "https://demo.example";
const copy = "/assets/copy-to-canvas";
const save = "/assets/save-from-canvas";
const remove = "/assets/delete";

function fixture() {
  const project = {
    key: "orbit",
    id: crypto.randomUUID(),
    userId: crypto.randomUUID(),
    images: [],
    canvasData: JSON.parse(JSON.stringify(orbit).replaceAll("https://example.invalid", origin)),
  };
  const db = new Map([[project.key, project]]);
  const helpers = {
    origin,
    projects: async () => [structuredClone(db.get(project.key))],
    change: async (key, update) => {
      const value = structuredClone(db.get(key));
      if (!update) return value;
      const next = update(value);
      db.set(key, next);
      return next;
    },
    data: (data, status = 200) => Response.json({ success: true, data }, { status }),
    fail: (message, code, status) =>
      Response.json({ success: false, error: { message, code } }, { status }),
  };
  async function post(path, body, status) {
    const request = new Request(origin + path, { method: "POST", body: JSON.stringify(body) });
    const response = await library(request, path, helpers);
    assert.equal(response.status, status);
    const json = await response.json();
    assert.equal(json.success, response.ok);
    return response.ok ? json.data : json.error;
  }
  return { project, db, helpers, post };
}

test("a local upload remains usable on the canvas after its library entry is deleted", async () => {
  const { project, db, post } = fixture();
  const assetId = crypto.randomUUID();
  const file = new Blob(["guest image"], { type: "image/png" });
  const r2Url = `${origin}/local-media/${assetId}`;
  db.set(`media:${assetId}`, file);
  db.set("assets", [
    { id: assetId, type: "image", title: "Poster", r2Url, width: 300, height: 200 },
  ]);
  const image = await post(copy, { assetId, projectId: project.id }, 201);
  assert.notEqual(image.id, assetId);
  assert.equal(image.projectId, project.id);
  assert.equal(image.mediaType, "image");
  assert.equal(image.r2Url, r2Url);
  assert.equal(image.originalFileName, "Poster");
  assert.equal(image.status, "completed");
  assert.deepEqual(await post(remove, { assetIds: [assetId, assetId] }, 200), { deleted: 1 });
  assert.deepEqual(await post(remove, { assetIds: [assetId] }, 200), { deleted: 0 });
  assert.deepEqual(db.get("assets"), []);
  assert.equal(db.get(`media:${assetId}`), file);
  assert.deepEqual(db.get(project.key).images, [image]);
  await post(copy, { assetId, projectId: project.id }, 404);
  const restored = await post(save, { aiImageId: image.id, title: "Another copy" }, 201);
  assert.equal(restored.title, "Another copy");
  assert.equal(restored.sourceAiImageId, image.id);
  assert.equal(restored.r2Url, r2Url);
  assert.equal(restored.mimeType, file.type);
  assert.equal(restored.fileSize, file.size);
});

test("bundled images and video clips round-trip with the editor media fields", async () => {
  const { project, post } = fixture();
  for (const { media, type } of project.canvasData.nodes.filter((node) => node.media)) {
    const asset = await post(save, { aiImageId: media.id }, 201);
    assert.equal(asset.type, type);
    const inserted = await post(copy, { assetId: asset.id, projectId: project.id }, 201);
    assert.equal(inserted.mediaType, type);
    assert.equal(inserted.r2Url, media.url);
    assert.equal(inserted.duration, media.duration ?? null);
    assert.equal(inserted.width, media.width);
    assert.equal(inserted.height, media.height);
  }
});

test("unavailable, external, ambiguous and mismatched media never reach the library", async () => {
  const { project, db, post } = fixture();
  const { media } = project.canvasData.nodes.find((node) => node.type === "image");
  const key = crypto.randomUUID();
  db.set(`media:${key}`, new Blob(["clip"], { type: "video/mp4" }));
  for (const url of [
    `${origin}.invalid/examples/media/serum.webp`,
    `${origin}/examples/media/unknown.webp`,
    `${origin}/examples/media/serum.webp?url=remote`,
    `${origin}/local-media/${crypto.randomUUID()}`,
    `${origin}/local-media/${key}`,
  ]) {
    media.url = url;
    await post(save, { aiImageId: media.id }, 404);
  }
  assert.equal(db.has("assets"), false);
});

test("scope and deletion batch validation happen before any mutation", async () => {
  const { project, db, post } = fixture();
  const assetId = crypto.randomUUID();
  const assets = [{ id: assetId, type: "audio" }];
  db.set("assets", assets);
  await post(copy, { assetId, projectId: project.id }, 400);
  await post(copy, { assetId, projectId: crypto.randomUUID() }, 404);
  await post(remove, { assetIds: [assetId], teamId: crypto.randomUUID() }, 400);
  await post(remove, { assetIds: [assetId, "invalid"] }, 400);
  await post(remove, { assetIds: Array(51).fill(assetId) }, 400);
  await post(save, { aiImageId: "orbit-0", folderId: crypto.randomUUID() }, 400);
  assert.equal(db.get("assets"), assets);
  assert.deepEqual(db.get(project.key).images, []);
});

test("a late insert cannot write into a newly reset project", async () => {
  const { project, db, helpers, post } = fixture();
  const asset = await post(save, { aiImageId: "orbit-0" }, 201);
  const replacement = { ...project, id: crypto.randomUUID() };
  helpers.projects = async () => {
    db.set(project.key, replacement);
    return [project];
  };
  await post(copy, { assetId: asset.id, projectId: project.id }, 404);
  assert.deepEqual(db.get(project.key), replacement);
});
