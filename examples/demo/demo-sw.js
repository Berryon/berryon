import { fitSample, readSample, samples } from "../catalog.js";
import { library } from "./library.js";

const origin = self.location.origin;
const userId = "bd120ff4-4f72-4b1f-af35-3575c5bda8cb";
const now = new Date().toISOString();
const profile = {
  id: userId,
  name: "Local demo",
  email: "guest@example.invalid",
  emailVerified: true,
  isAdmin: false,
  createdAt: now,
  updatedAt: now,
  timezone: "UTC",
  balanceMicroUsd: 0,
};
const data = (value, status = 200) => Response.json({ success: true, data: value }, { status });
const fail = (message, code = "DEMO_ONLY", status = 403) =>
  Response.json({ success: false, error: { message, code } }, { status });
let connection;
function openDb() {
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    const request = indexedDB.open("berryon-examples-v1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("workspace");
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        connection = null;
      };
      db.onversionchange = () => {
        connection = null;
        db.close();
      };
      resolve(db);
    };
    request.onblocked = () => reject(new Error("Storage blocked"));
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    connection = null;
    throw error;
  });
  return connection;
}
async function change(key, update) {
  const database = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("workspace", update ? "readwrite" : "readonly");
    const store = transaction.objectStore("workspace");
    const read = store.get(key);
    let result;
    read.onsuccess = () => {
      result = read.result;
      if (update) {
        try {
          result = update(result);
          if (result === undefined) store.delete(key);
          else store.put(result, key);
        } catch (error) {
          transaction.abort();
          reject(error);
        }
      }
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error);
  });
}
async function projects() {
  const rows = await Promise.all(samples.map((s) => change(s.key)));
  return rows.filter(Boolean);
}
async function openSample(key, reset, query) {
  const sample = samples.find((s) => s.key === key);
  if (!sample) return fail("Unknown example");
  const width = Number(query.get("w")) || 1440,
    height = Number(query.get("h")) || 850;
  const existing = await change(key);
  const canvasData = !reset && existing ? null : await readSample(key, width, height);
  let stale = false;
  const project = await change(key, (old) => {
    if (reset && old?.id !== query.get("id")) {
      stale = true;
      return old;
    }
    if (old && !reset) {
      if (old.width !== width || Math.abs(old.height - height) > 160) {
        fitSample(old.canvasData, width, height);
        old.width = width;
        old.height = height;
      }
      return old;
    }
    return {
      id: crypto.randomUUID(),
      key,
      width,
      height,
      userId,
      name: sample.name,
      editorType: sample.kind,
      defaultChatComposerMode: "generate-image",
      canvasRevision: 0,
      images: [],
      createdAt: now,
      updatedAt: now,
      canvasData,
    };
  });
  if (stale) return fail("Example reset in another tab", "STALE_EXAMPLE", 409);
  return Response.json({ id: project.id });
}
async function patch(project, body) {
  let mismatch = false;
  const delta = body.canvasDelta;
  const saved = await change(project.key, (current) => {
    const base = delta?.baseRevision ?? body.baseRevision;
    if (
      current?.id !== project.id ||
      (base !== undefined && base !== current.canvasRevision) ||
      (current.editorType === "flow" &&
        body.canvasData &&
        body.canvasData.revision !== current.canvasData.revision + 1)
    ) {
      mismatch = true;
      return current;
    }
    if (delta) {
      const { document } = current.canvasData;
      for (const id of delta.removed || []) delete document.store[id];
      document.store = { ...document.store, ...delta.added, ...delta.updated };
      if (delta.schema) document.schema = delta.schema;
      if (delta.session) current.canvasData.session = delta.session;
    } else if (body.canvasData) current.canvasData = body.canvasData;
    if (delta || body.canvasData) current.canvasRevision++;
    if (body.name) current.name = body.name;
    return { ...current, updatedAt: new Date().toISOString() };
  });
  if (mismatch)
    return fail(
      "Reload this sample before saving",
      delta ? "CANVAS_DELTA_REVISION_MISMATCH" : "CANVAS_REVISION_CONFLICT",
      409,
    );
  return data({ ...saved, supportsCanvasDelta: true });
}
async function media(request, blob) {
  const headers = new Headers({
    "Content-Type": blob.type,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
  });
  const range = request.headers.get("Range")?.match(/^bytes=(\d+)-(\d*)$/);
  if (!range) return new Response(blob, { headers });
  const start = Number(range[1]),
    end = Math.min(Number(range[2] || blob.size - 1), blob.size - 1);
  if (start > end)
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${blob.size}` },
    });
  headers.set("Content-Range", `bytes ${start}-${end}/${blob.size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(blob.slice(start, end + 1), { status: 206, headers });
}
const empty = {
  "/admin/check": { isAdmin: false },
  "/subjects/list": { items: [] },
  "/flow-templates/list": { items: [] },
  "/flow-templates/public": {},
  "/orders": { orders: [] },
  "/project-folders/list": [],
  "/agent/skills/list": { skills: [] },
  "/agent/messages": { messages: [], nextCursor: null },
  "/agent/deliverables/status": { deliverables: [] },
  "/brand-briefs/list": { brandKits: [] },
  "/brand-briefs/get": { brief: null, exists: false },
  "/assets/folders/list": [],
  "/assets/folders/initialize": [],
  "/moodboards/list": { items: [], nextCursor: null },
};
async function api(request, path, clientId) {
  if (path === "/auth/get-session")
    return Response.json({
      user: profile,
      session: {
        id: userId,
        userId,
        createdAt: now,
        updatedAt: now,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      },
    });
  if ((path === "/user/me" && request.method === "GET") || path === "/user/timezone")
    return data(profile);
  if (path === "/agent/events") return data({ events: [] });
  if (path === "/project-review/sync")
    return data({
      project: { id: (await request.json()).projectId, name: "Demo", owner: profile },
      viewer: { id: userId, isOwner: true, canComment: false },
      revision: "0",
      presence: [],
      threads: [],
    });
  if (path === "/generation-tasks/browse") return data({ items: [], tasks: [], nextCursor: null });
  if (path.endsWith("/events") && request.headers.get("accept")?.includes("text/event-stream"))
    return new Response("retry: 3600000\n\n", { headers: { "Content-Type": "text/event-stream" } });
  if (Object.hasOwn(empty, path)) return data(empty[path]);
  if (path.startsWith("/projects/")) {
    const rows = await projects();
    if (path === "/projects/list") {
      const { editorType, page, limit } = await request.json();
      const filtered = rows.filter((p) => !editorType || p.editorType === editorType);
      return data({ projects: filtered, pagination: { page, limit, total: filtered.length } });
    }
    const project = rows.find((p) => path === `/projects/${p.id}`);
    if (!project) return fail("Example unavailable", "NOT_FOUND", 404);
    if (request.method === "GET") return data({ ...project, supportsCanvasDelta: true });
    if (request.method === "PATCH") return patch(project, await request.json());
  }
  if (/^\/(assets|ai-images|ai-videos)\/presign$/.test(path)) {
    const key = crypto.randomUUID();
    const uploadUrl = `${origin}/local-media/${key}`;
    return data({ key, uploadUrl, cdnUrl: uploadUrl });
  }
  if (/^\/(assets|ai-images|ai-videos)\/presign\/confirm$/.test(path)) {
    const meta = await request.json();
    const file = await change(`media:${meta.key}`);
    if (!file) return fail("Missing local file");
    const item = {
      id: meta.key,
      type: file.type.split("/")[0],
      mimeType: file.type,
      fileSize: file.size,
      title: meta.filename,
      r2Url: `${origin}/local-media/${meta.key}`,
      width: meta.width,
      height: meta.height,
      duration: meta.duration,
      createdAt: now,
      updatedAt: now,
    };
    await change("assets", (items = []) => [
      item,
      ...items.filter((asset) => asset.id !== item.id),
    ]);
    return data(item);
  }
  if (["/assets/copy-to-canvas", "/assets/save-from-canvas", "/assets/delete"].includes(path)) {
    return library(request, path, { change, projects, data, fail, origin });
  }
  if (path === "/assets/usage") {
    const items = (await change("assets")) ?? [];
    const totalBytes = items.reduce((sum, item) => sum + (item.fileSize ?? 0), 0);
    const storage = await navigator.storage?.estimate?.();
    return data({
      totalBytes,
      imageCount: items.filter((item) => item.type === "image").length,
      videoCount: items.filter((item) => item.type === "video").length,
      promptCount: 0,
      canvasUploadBytes: 0,
      canvasUploadCount: 0,
      workspaceStorageBytes: storage?.usage ?? totalBytes,
      workspaceStorageLimitBytes: storage?.quota ?? totalBytes,
    });
  }
  if (path === "/assets/list") {
    const { type, search } = await request.json();
    const query = search?.trim().toLowerCase();
    return data({
      items: ((await change("assets")) || []).filter(
        (i) => (!type || i.type === type) && (!query || i.title?.toLowerCase().includes(query)),
      ),
      nextCursor: null,
    });
  }
  if (request.method === "GET") return fail("Unavailable in demo");
  const client = clientId && (await self.clients.get(clientId));
  if (client) client.postMessage("restricted");
  return fail("Demo mode · Self-host or open Berryon Cloud for online features.");
}
async function route(request, path, clientId) {
  if (path === "/api" || path.startsWith("/api/")) return api(request, path.slice(4), clientId);
  if (path.startsWith("/guest/")) {
    const [, , operation, key] = path.split("/");
    return openSample(
      key,
      operation === "reset" && request.method === "POST",
      new URL(request.url).searchParams,
    );
  }
  if (path.startsWith("/local-media/")) {
    const id = path.slice(13);
    if (!/^[a-f0-9-]{36}$/.test(id)) return fail("Invalid file");
    if (request.method === "PUT") {
      const file = await request.blob();
      if (
        !/^(image\/(png|jpe?g|webp|gif|avif)|video\/(mp4|webm|quicktime)|audio\/[\w.+-]+)$/.test(
          file.type,
        )
      )
        return fail("Unsupported media");
      let exists = false;
      await change(`media:${id}`, (current) => {
        exists = !!current;
        return current ?? file;
      });
      if (exists) return fail("Already uploaded", "CONFLICT", 409);
      return new Response(null, { status: 204 });
    }
    const blob = await change(`media:${id}`);
    return blob ? media(request, blob) : fail("File not found", "NOT_FOUND", 404);
  }
  if (
    request.mode === "navigate" &&
    request.destination === "iframe" &&
    /^\/(canvas|flows)\/[a-f0-9-]{36}$/.test(path)
  )
    return fetch("/editor.html", { credentials: "omit" });
  if (request.method !== "GET" && request.method !== "HEAD") return fail("Not available offline");
  if (request.headers.has("Range")) {
    const response = await fetch(request.url);
    if (response.ok) return media(request, await response.blob());
    return response;
  }
  return fetch(request);
}
self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== origin) {
    if (request.method !== "GET" && request.method !== "HEAD") event.respondWith(Response.error());
    return;
  }
  event.respondWith(
    route(request, url.pathname, event.clientId).catch((error) => {
      if (error instanceof SyntaxError) return fail("Invalid data", "BAD_REQUEST", 400);
      if (error instanceof DOMException || error.message === "Storage blocked")
        return fail("Local storage unavailable", "LOCAL_STORAGE", 507);
      return Response.error();
    }),
  );
});
