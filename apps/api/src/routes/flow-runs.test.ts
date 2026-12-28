import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { db } from "../db";
import { flowRuns, projects } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import routes from "./flow-runs";

const session = vi.hoisted(() => ({ user: { id: "" } }));
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: () => session }));
it("does not let another account read or stop a project run", async () => {
  const owner = await createTestUser();
  session.user.id = (await createTestUser()).id;
  const project = await createTestProject(owner.id);
  await db.update(projects).set({ editorType: "flow" }).where(eq(projects.id, project.id));
  const [run] = await db
    .insert(flowRuns)
    .values({
      projectId: project.id,
      userId: owner.id,
      groupId: "g",
      approvalId: crypto.randomUUID(),
      commandHash: "test",
      approvedMicroUsd: 0,
    })
    .returning();
  expect((await routes.request(`/${project.id}`)).status).toBe(404);
  expect((await routes.request(`/${project.id}/${run.id}/stop`, { method: "POST" })).status).toBe(
    404,
  );
  expect((await db.select().from(flowRuns))[0].status).toBe("active");
});
