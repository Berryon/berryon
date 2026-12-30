// Isolated fixtures for the built SPA. No endpoint forwards requests to a live service.
import { existsSync } from "node:fs";
import { resolve, sep } from "node:path";

import {
  ACTIVE_RELEASE_CAMPAIGN,
  RELEASE_CAMPAIGN_STORAGE_KEY,
} from "../src/lib/release-campaign.ts";

const root = resolve(import.meta.dirname, "../build/client");
const shell = existsSync(resolve(root, "__spa-fallback.html"))
  ? "/__spa-fallback.html"
  : "/index.html";
export const origin = "https://berryon.test";
export const canvasId = "11111111-1111-4111-8111-111111111196";
export const secondCanvasId = "11111111-1111-4111-8111-111111111197";
export const flowId = "11111111-1111-4111-8111-111111111180";
export const dialogFlowId = "11111111-1111-4111-8111-111111111181";
const now = new Date().toISOString();
const user = {
  id: "11111111-1111-4111-8111-111111111100",
  name: "Local Test",
  balanceMicroUsd: 14210000,
  email: "tester@example.test",
  emailVerified: true,
  createdAt: now,
  updatedAt: now,
  timezone: "America/Los_Angeles",
  bio: "Original",
  website: "https://example.test/original",
};

function flowNode(id, type, x, extra = {}) {
  return {
    id,
    type,
    title: id,
    position: { x, y: 270 },
    media: null,
    draft: { prompt: "", count: 1 },
    origin: null,
    ...extra,
  };
}

function project(id, owner = user) {
  const flow = id === flowId || id === dialogFlowId;
  return {
    id,
    userId: owner.id,
    name: owner.id === user.id ? "Interaction test" : "Second account design",
    defaultChatComposerMode: "agent",
    editorType: flow ? "flow" : "canvas",
    canvasRevision: 0,
    images: [],
    createdAt: now,
    updatedAt: now,
    canvasData: flow
      ? {
          format: "berryon-node-flow",
          version: 2,
          revision: 0,
          viewportInitialized: true,
          viewport: { x: id === flowId ? 60 : 0, y: 0, zoom: 1 },
          edges: [],
          runs: [],
          nodes:
            id === flowId
              ? ["first", "second", "shot-1", "shot-2", "shot-3", "shot-4", "shot-5", "shot-6"].map(
                  (id, i) => flowNode(id, "image", 200 + i * 500),
                )
              : [
                  flowNode("notes", "text", 200, { text: "Opening line" }),
                  flowNode("clip", "video", 200, {
                    position: { x: 200, y: 650 },
                    title: "长标题".repeat(16),
                    media: { id: "clip-1", url: `${origin}/clip.mp4`, duration: 5 },
                  }),
                  flowNode("playlist", "playlist", 700, {
                    position: { x: 700, y: 650 },
                    playlist: { clips: [{ nodeId: "clip", trimStart: 0, trimEnd: 5 }] },
                  }),
                  flowNode("picture", "image", 700, {
                    media: {
                      id: "picture-1",
                      url: `${origin}/favicon-32.png`,
                      width: 32,
                      height: 32,
                    },
                  }),
                ],
        }
      : null,
  };
}

export async function installFixtures(context, delays = new Map()) {
  await context.addInitScript(({ key, id }) => localStorage.setItem(key, JSON.stringify([id])), {
    key: RELEASE_CAMPAIGN_STORAGE_KEY,
    id: ACTIVE_RELEASE_CAMPAIGN.id,
  });
  const profile = { ...user, isAdmin: false };
  const data = {
    "/api/user/me": profile,
    "/api/project-review/flow/link": { token: null, allowCopy: false },
    "/api/orders": { orders: [] },
    "/api/project-folders/list": [],
    "/api/projects": project(flowId),
    [`/api/projects/${canvasId}`]: project(canvasId),
    [`/api/projects/${flowId}`]: project(flowId),
    [`/api/projects/${dialogFlowId}`]: project(dialogFlowId),
    "/api/agent/skills/list": {
      skills: [
        {
          id: "photo-to-oil-painting",
          title: "Oil Painting",
          description: "Style",
          version: "1",
          inputs: [],
          category: "style",
          recommended: false,
          slots: [{ key: "painting", name: { en: "Painting", "zh-CN": "油画" }, count: 1 }],
          taskDraft: {
            revision: 1,
            template: { en: "Paint in oils", "zh-CN": "绘制油画" },
            placeholders: {},
          },
          samples: [],
          cover: null,
          order: 1,
        },
      ],
    },
    "/api/agent/messages": {
      messages: [
        {
          id: "11111111-1111-4111-8111-111111111102",
          role: "assistant",
          createdAt: now,
          content: [
            {
              type: "action",
              action: {
                type: "web_search",
                label: "Search",
                toolCallId: "visual-example",
                status: "success",
                webSearch: {
                  mode: "text_to_image",
                  retrievedAt: now,
                  sources: [{ url: "https://example.com/example", title: "Studio" }],
                  cards: [
                    {
                      id: "11111111-1111-4111-8111-111111111103",
                      sourceIndex: 0,
                      notes: {
                        label: "Quiet studio",
                        light: "Indirect light",
                        composition: "Offset",
                        palette: "Sand",
                        material: "Matte paper",
                      },
                    },
                  ],
                },
              },
            },
          ],
        },
      ],
      nextCursor: null,
      hasMore: false,
    },
    "/api/agent/deliverables/status": { deliverables: [] },
    "/api/brand-briefs/list": { brandKits: [] },
    "/api/brand-briefs/get": { brief: null, exists: false },
    "/api/assets/folders/list": [],
    "/api/assets/folders/initialize": [],
    "/api/moodboards/list": {
      items: [{ id: "blue", name: "Blue sample", previewImages: [], imageCount: 1 }],
      nextCursor: null,
    },
  };
  const headers = {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "GET,OPTIONS,POST,PATCH,PUT",
  };
  const reviewThreads = [];
  await context.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (url.origin === origin && !path.startsWith("/api/")) {
      const file = resolve(root, `.${req.isNavigationRequest() ? shell : path}`);
      if (file.startsWith(root + sep) && existsSync(file)) return route.fulfill({ path: file });
      return route.fulfill({ status: 404 });
    }
    if (url.hostname === "cdn.tldraw.com" && path.endsWith(".json"))
      return route.fulfill({ headers, json: {} });
    if (req.resourceType() === "image" || /\.(png|webp|svg)$/.test(path))
      return route.fulfill({ path: resolve(root, "favicon-32.png"), headers });
    if (![origin, "https://api.berryon.test"].includes(url.origin)) return route.abort();
    if (req.method() === "OPTIONS")
      return route.fulfill({
        status: 204,
        headers: {
          ...headers,
          "access-control-allow-headers":
            req.headers()["access-control-request-headers"] ?? "content-type",
        },
      });
    const expectedOwner = req.headers()["x-expected-user-id"];
    if (expectedOwner !== undefined && expectedOwner !== profile.id)
      return route.fulfill({
        headers,
        status: 401,
        json: { success: false, error: { code: "UNAUTHORIZED" } },
      });
    if (path === "/api/profiles/update" || (path === "/api/user/me" && req.method() === "PATCH")) {
      Object.assign(profile, req.postDataJSON());
      // Response belongs to the account that submitted it, even if another tab switches meanwhile.
      const saved = { ...profile };
      const delay = delays.get(path);
      if (typeof delay === "function") await delay(req);
      else if (delay) await delay;
      return route.fulfill({ headers, json: { success: true, data: saved } });
    }
    if (delays.has(path)) {
      const status = await delays.get(path);
      if (status) return route.fulfill({ headers, status, json: { success: false } });
    }
    if (path === "/api/auth/get-session")
      return route.fulfill({
        headers,
        json: {
          user: profile,
          session: {
            id: `session-${profile.id}`,
            userId: profile.id,
            createdAt: now,
            updatedAt: now,
            expiresAt: new Date(Date.now() + 86400000).toISOString(),
            token: "test",
          },
        },
      });
    if (path.endsWith("/events"))
      return route.fulfill({ headers, contentType: "text/event-stream", body: ": mock\n\n" });
    if (path === "/api/user/timezone") {
      profile.timezone = req.postDataJSON().timezone;
      return route.fulfill({ headers, json: { success: true, data: profile } });
    }
    if (path === "/api/user/balance/history") {
      const entry = {
        id: profile.id,
        type: "generation",
        amountMicroUsd: -1000,
        projectName: `Usage for ${profile.email}`,
        createdAt: now,
      };
      return route.fulfill({
        headers,
        json: { success: true, data: { entries: [entry], pagination: { total: 1 } } },
      });
    }
    if (path === "/api/project-review/comment-add") {
      const { body, anchor } = req.postDataJSON();
      const id = `11111111-1111-4111-8111-1111111112${reviewThreads.length + 10}`;
      const author = { id: profile.id, name: "Test", image: null };
      const comment = { id, author, body, deleted: false, createdAt: now, updatedAt: now };
      const comments = [comment];
      reviewThreads.push({
        id,
        authorId: profile.id,
        anchor,
        resolved: false,
        createdAt: now,
        comments,
      });
      return route.fulfill({
        headers,
        json: { success: true, data: { threadId: id, commentId: id } },
      });
    }
    if (path === "/api/project-review/sync") {
      const { projectId } = req.postDataJSON();
      const owner = { id: profile.id, name: "Test", image: null };
      return route.fulfill({
        headers,
        json: {
          success: true,
          data: {
            project: { id: projectId, name: "Test", owner },
            viewer: { id: profile.id, isOwner: true, canComment: true },
            revision: "1",
            presence: [],
            threads: reviewThreads,
          },
        },
      });
    }
    if (path.startsWith("/api/flow-runs/"))
      return route.fulfill({
        headers,
        json: { success: true, data: { enabled: false, revision: 0, runs: [] } },
      });
    if (path === "/api/projects/list") {
      const { editorType, page, limit } = req.postDataJSON();
      const rows =
        profile.id === user.id
          ? [project(canvasId), project(flowId)]
          : [project(secondCanvasId, profile)];
      const projects = rows.filter((row) => !editorType || editorType === row.editorType);
      return route.fulfill({
        headers,
        json: {
          success: true,
          data: { projects, pagination: { page, limit, total: projects.length } },
        },
      });
    }
    if (path === "/api/assets/list") {
      const { type, search } = req.postDataJSON();
      const items =
        type === "prompt"
          ? [{ id: "p1", type: "prompt", name: "Light", content: "Muted studio lighting" }]
          : [1, 2].map((i) => ({
              id: `11111111-1111-4111-8111-11111111116${i}`,
              title: profile.id === user.id ? `Test ${i}` : `Second asset ${i}`,
              type: "image",
              r2Url: `${origin}/favicon-32.png`,
              width: 32,
              height: 32,
              createdAt: now,
              updatedAt: now,
            }));
      return route.fulfill({
        headers,
        json: {
          success: true,
          data: {
            items: search
              ? items.filter((item) => (item.content ?? item.name).includes(search))
              : items,
            nextCursor: null,
          },
        },
      });
    }
    return route.fulfill({
      headers,
      json: {
        success: true,
        data: data[path] ?? {
          items: [],
          tasks: [],
          messages: [],
          events: [],
          images: [],
          exists: false,
          nextCursor: null,
        },
      },
    });
  });
  return profile;
}
