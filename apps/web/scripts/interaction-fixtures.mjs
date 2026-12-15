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
export const flowId = "11111111-1111-4111-8111-111111111180";
export const dialogFlowId = "11111111-1111-4111-8111-111111111181";
const now = new Date().toISOString();
const user = {
  id: "11111111-1111-4111-8111-111111111100",
  name: "Local Test",
  email: "tester@example.test",
  emailVerified: true,
  createdAt: now,
  updatedAt: now,
  timezone: "America/Los_Angeles",
  bio: "Original",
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

function project(id) {
  const flow = id === flowId || id === dialogFlowId;
  return {
    id,
    userId: user.id,
    name: "Interaction test",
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
          viewport: { x: 0, y: 0, zoom: 1 },
          edges: [],
          runs: [],
          nodes:
            id === flowId
              ? ["first", "second"].map((id, i) => flowNode(id, "image", 200 + i * 500))
              : [
                  flowNode("notes", "text", 200, { text: "Opening line" }),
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

export async function installFixtures(context) {
  await context.addInitScript(({ key, id }) => localStorage.setItem(key, JSON.stringify([id])), {
    key: RELEASE_CAMPAIGN_STORAGE_KEY,
    id: ACTIVE_RELEASE_CAMPAIGN.id,
  });
  const profile = { ...user };
  const data = {
    "/api/user/me": profile,
    "/api/projects/list": { projects: [], nextCursor: null },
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
          samples: [],
          cover: null,
          order: 1,
        },
      ],
    },
    "/api/agent/messages": { messages: [], nextCursor: null, hasMore: false },
    "/api/agent/deliverables/status": { deliverables: [] },
    "/api/brand-briefs/list": { brandKits: [] },
    "/api/brand-briefs/get": { brief: null, exists: false },
    "/api/assets/folders/list": [],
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
    if (path === "/api/auth/get-session")
      return route.fulfill({
        headers,
        json: {
          user: profile,
          session: {
            id: "test",
            userId: user.id,
            createdAt: now,
            updatedAt: now,
            expiresAt: new Date(Date.now() + 86400000).toISOString(),
            token: "test",
          },
        },
      });
    if (path.endsWith("/events"))
      return route.fulfill({ headers, contentType: "text/event-stream", body: ": mock\n\n" });
    if (path === "/api/user/timezone") profile.timezone = req.postDataJSON().timezone;
    if (path === "/api/assets/list") {
      const { type, search } = req.postDataJSON();
      const items =
        type === "prompt"
          ? [{ id: "p1", type: "prompt", name: "Light", content: "Muted studio lighting" }]
          : [1, 2].map((i) => ({
              id: `11111111-1111-4111-8111-11111111116${i}`,
              name: `Test ${i}`,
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
}
