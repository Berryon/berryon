import { createNodeFlowDocument } from "@repo/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db";
import { projects } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import { mediaCdnUrl } from "./media-url";
import { findProjectCanvasCovers, readCanvasCover } from "./project-canvas-cover";

async function projectWith(userId: string, canvasData: unknown) {
  const project = await createTestProject(userId, { name: "Cover" });
  await db.update(projects).set({ canvasData }).where(eq(projects.id, project.id));
  return project.id;
}

describe("project canvas covers", () => {
  it("reads the first media from flow and design canvases and skips empty ones", async () => {
    const owner = await createTestUser();
    const flow = await projectWith(owner.id, {
      ...createNodeFlowDocument(),
      nodes: [
        { type: "text", media: null },
        { type: "image", media: null },
        {
          type: "video",
          media: { id: "clip", url: "assets/u/clip.mp4", width: 1280, height: 720 },
        },
      ],
    });
    const design = await projectWith(owner.id, {
      document: {
        store: {
          "shape:1": { typeName: "shape", type: "image" },
          "asset:0": {
            id: "asset:0",
            typeName: "asset",
            type: "image",
            props: { src: "data:image/png;base64,AAAA", w: 1, h: 1 },
          },
          "asset:1": {
            id: "asset:1",
            typeName: "asset",
            type: "image",
            props: { src: "assets/u/poster.webp", w: 1600, h: 1000 },
          },
        },
      },
    });
    const empty = await projectWith(owner.id, []);

    const covers = await findProjectCanvasCovers([flow, design, empty]);
    expect(covers.get(flow)).toEqual({
      id: "clip",
      r2Url: mediaCdnUrl("assets/u/clip.mp4"),
      mediaType: "video",
      width: 1280,
      height: 720,
      coverUrl: null,
    });
    expect(covers.get(design)?.coverUrl).toBe(mediaCdnUrl("assets/u/poster.webp"));
    expect(covers.has(empty)).toBe(false);
  });

  it("never returns embedded bytes as a cover", () => {
    const asset = { id: "asset:1", type: "image", props: { src: "data:image/png;base64,AAAA" } };
    expect(readCanvasCover(null, asset)).toBeNull();
    expect(readCanvasCover(null, null)).toBeNull();
  });
});
