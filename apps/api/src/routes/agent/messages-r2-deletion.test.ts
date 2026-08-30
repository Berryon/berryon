import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { agentMessages, agentRuns } from "../../db/schema";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

const { mockDeleteFromR2 } = vi.hoisted(() => ({
  mockDeleteFromR2: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: { id: "snapshot-user", name: "Snapshot User", email: "snapshot@example.com" },
    session: { id: "snapshot-session" },
  }),
}));

vi.mock("../../lib/r2", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../lib/r2")>();
  return { ...original, deleteFromR2: mockDeleteFromR2 };
});

import messagesRoute from "./messages";

describe("Agent message snapshot deletion", () => {
  beforeEach(async () => {
    mockDeleteFromR2.mockClear();
    await cleanupDatabase();
  });

  it("deletes R2 request snapshots with the conversation", async () => {
    const user = await createTestUser({ id: "snapshot-user" });
    const project = await createTestProject(user.id);
    const [message] = await getDb()
      .insert(agentMessages)
      .values({
        projectId: project.id,
        userId: user.id,
        role: "user",
        content: [{ type: "text", content: "Hello" }],
      })
      .returning();
    await getDb()
      .insert(agentRuns)
      .values({
        projectId: project.id,
        userId: user.id,
        userMessageId: message.id,
        status: "completed",
        model: "deepseek-v4-flash-vision-exp",
        requestSnapshot: { r2Key: "agent-logs/prod/run-1.json", size: 128 },
      });
    const app = new Hono().route("/messages", messagesRoute);

    const response = await app.request(`/messages?projectId=${project.id}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(200);
    expect(mockDeleteFromR2).toHaveBeenCalledWith("agent-logs/prod/run-1.json");
  });
});
