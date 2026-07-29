import { randomUUID } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { agentMessages } from "../../db/schema";
import { ProjectAgentMemoryRepository } from "../../lib/project-agent-memory-repository";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { prepareProjectMemory } from "./project-memory";

const compactedMemory = {
  summary: "A premium pet food campaign",
  decisions: ["Use restrained editorial photography"],
  constraints: ["Avoid cartoon styling"],
  openLoops: ["Choose the launch headline"],
};

describe("project memory preparation", () => {
  beforeEach(cleanupDatabase);

  it("does not call the model before the history reaches the compaction threshold", async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    await insertMessages(project.id, user.id, 2);
    const { client, create } = createMemoryClient(compactedMemory);

    const prepared = await prepareProjectMemory({
      projectId: project.id,
      userId: user.id,
      client,
      model: "MiniMax-M2.7",
    });

    expect(create).not.toHaveBeenCalled();
    expect(prepared.memory).toBeNull();
    expect(prepared.telemetry).toMatchObject({
      revision: 0,
      compactionAttempted: false,
      compactedMessageCount: 0,
    });
  });

  it("compacts the oldest batch without replaying structured task segments", async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    const messageIds = await insertMessages(project.id, user.id, 20, {
      firstUserText: "Remember the durable direction",
      assistantTaskId: "task-that-must-not-enter-memory",
    });
    const { client, create } = createMemoryClient(compactedMemory);

    const prepared = await prepareProjectMemory({
      projectId: project.id,
      userId: user.id,
      client,
      model: "MiniMax-M2.7",
    });

    expect(create).toHaveBeenCalledTimes(1);
    const request = create.mock.calls[0][0] as {
      messages: Array<{ content: string }>;
    };
    expect(request.messages[0].content).toContain("Remember the durable direction");
    expect(request.messages[0].content).not.toContain("task-that-must-not-enter-memory");
    expect(prepared.memory).toMatchObject({
      content: compactedMemory,
      revision: 1,
      updatedThroughMessageId: messageIds[7],
    });
    expect(prepared.telemetry).toMatchObject({
      compactionAttempted: true,
      compactionSucceeded: true,
      compactedMessageCount: 8,
    });
  });

  it("keeps the previous memory when compaction fails", async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    await insertMessages(project.id, user.id, 20);
    const repository = new ProjectAgentMemoryRepository(getDb());
    const existing = await repository.upsert({
      projectId: project.id,
      content: compactedMemory,
      updatedThroughMessageId: null,
      expectedRevision: 0,
    });
    const create = vi.fn().mockRejectedValue(new Error("provider unavailable"));
    const client = { messages: { create } } as unknown as Anthropic;

    const prepared = await prepareProjectMemory({
      projectId: project.id,
      userId: user.id,
      client,
      model: "MiniMax-M2.7",
      repository,
    });

    expect(prepared.memory).toMatchObject(existing ?? {});
    expect(prepared.telemetry).toMatchObject({
      revision: 1,
      compactionAttempted: true,
      compactionSucceeded: false,
      compactedMessageCount: 0,
    });
    expect(await repository.read(project.id)).toMatchObject(existing ?? {});
  });
});

function createMemoryClient(content: typeof compactedMemory) {
  const create = vi.fn().mockResolvedValue({
    content: [
      {
        type: "tool_use",
        id: "toolu_memory",
        name: "update_project_memory",
        input: content,
      },
    ],
    stop_reason: "tool_use",
  });
  return {
    client: { messages: { create } } as unknown as Anthropic,
    create,
  };
}

async function insertMessages(
  projectId: string,
  userId: string,
  count: number,
  options: { firstUserText?: string; assistantTaskId?: string } = {},
) {
  const ids = Array.from({ length: count }, () => randomUUID());
  const startedAt = Date.now() - count * 1_000;
  await getDb()
    .insert(agentMessages)
    .values(
      ids.map((id, index) => {
        const role = index % 2 === 0 ? "user" : "assistant";
        let text = `${role} message ${index + 1}`;
        if (index === 0 && options.firstUserText) text = options.firstUserText;
        if (index === 1 && options.assistantTaskId) {
          text += `\n[Generation task ${options.assistantTaskId}] image status=queued`;
        }
        const content =
          index === 1 && options.assistantTaskId
            ? [
                { type: "text" as const, content: text },
                {
                  type: "generation_task" as const,
                  taskId: options.assistantTaskId,
                  mediaType: "image" as const,
                  status: "queued" as const,
                },
              ]
            : [{ type: "text" as const, content: text }];
        return {
          id,
          projectId,
          userId,
          role,
          content,
          createdAt: new Date(startedAt + index * 1_000),
        };
      }),
    );
  return ids;
}
