import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { agentMessages } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import {
  ProjectAgentMemoryRepository,
  projectAgentMemoryContentSchema,
} from "./project-agent-memory-repository";

const initialContent = {
  summary: "Initial project summary",
  decisions: ["Use a square format"],
  constraints: ["Keep the logo visible"],
  openLoops: ["Choose the final headline"],
};

describe("project-agent-memory-repository", () => {
  it("bounds persisted memory content", () => {
    expect(() =>
      projectAgentMemoryContentSchema.parse({
        ...initialContent,
        summary: "x".repeat(2001),
      }),
    ).toThrow();
    expect(() =>
      projectAgentMemoryContentSchema.parse({
        ...initialContent,
        decisions: Array.from({ length: 21 }, () => "decision"),
      }),
    ).toThrow();
    expect(() =>
      projectAgentMemoryContentSchema.parse({
        ...initialContent,
        constraints: ["x".repeat(301)],
      }),
    ).toThrow();
  });

  it("reads and creates one memory row per project", async () => {
    const repository = new ProjectAgentMemoryRepository(getDb());
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    const messageId = randomUUID();
    await getDb()
      .insert(agentMessages)
      .values({
        id: messageId,
        projectId: project.id,
        userId: user.id,
        role: "user",
        content: [{ type: "text", content: "Remember this" }],
      });

    expect(await repository.read(project.id)).toBeNull();

    const created = await repository.upsert({
      projectId: project.id,
      content: initialContent,
      updatedThroughMessageId: messageId,
      expectedRevision: 0,
    });

    expect(created).toMatchObject({
      projectId: project.id,
      content: initialContent,
      updatedThroughMessageId: messageId,
      revision: 1,
    });
    expect(await repository.read(project.id)).toMatchObject(created ?? {});
  });

  it("rejects a stale revision without overwriting the current memory", async () => {
    const repository = new ProjectAgentMemoryRepository(getDb());
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    const created = await repository.upsert({
      projectId: project.id,
      content: initialContent,
      updatedThroughMessageId: null,
      expectedRevision: 0,
    });
    expect(created?.revision).toBe(1);

    const currentContent = { ...initialContent, summary: "Current summary" };
    const current = await repository.upsert({
      projectId: project.id,
      content: currentContent,
      updatedThroughMessageId: null,
      expectedRevision: 1,
    });
    expect(current?.revision).toBe(2);

    const stale = await repository.upsert({
      projectId: project.id,
      content: { ...initialContent, summary: "Stale summary" },
      updatedThroughMessageId: null,
      expectedRevision: 1,
    });

    expect(stale).toBeNull();
    expect(await repository.read(project.id)).toMatchObject({
      content: currentContent,
      revision: 2,
    });
  });
});
