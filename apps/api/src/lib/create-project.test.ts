import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db";
import { projects } from "../db/schema";
import { createTestUser } from "../test/setup";
import { createProject } from "./create-project";

process.env.R2_CDN_DOMAIN = "img.berryon.ai";

const flowDocument = {
  format: "berryon.node-flow",
  version: 2,
  revision: 0,
  nodes: [{ id: "n1", media: { url: "https://img.berryon.ai/projects/p/images/a.png" } }],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  runs: [],
};

describe("createProject", () => {
  it("owns the project by the caller and defaults the composer mode to agent", async () => {
    const user = await createTestUser();
    const project = await createProject(user.id, { name: "Plain", isPublic: false });

    expect(project.userId).toBe(user.id);
    expect(project.name).toBe("Plain");
    expect(project.defaultChatComposerMode).toBe("agent");
  });

  it("keeps an explicit composer mode", async () => {
    const user = await createTestUser();
    const project = await createProject(user.id, {
      name: "Image",
      isPublic: false,
      defaultChatComposerMode: "generate-image",
    });
    expect(project.defaultChatComposerMode).toBe("generate-image");
  });

  it("persists canvas media as storage keys instead of CDN URLs", async () => {
    const user = await createTestUser();
    const created = await createProject(user.id, {
      name: "Flow",
      isPublic: false,
      canvasData: flowDocument as never,
    });

    const [stored] = await db.select().from(projects).where(eq(projects.id, created.id));
    expect(stored.userId).toBe(user.id);
    expect(stored.canvasData).toMatchObject({
      nodes: [{ media: { url: "projects/p/images/a.png" } }],
    });
  });
});
