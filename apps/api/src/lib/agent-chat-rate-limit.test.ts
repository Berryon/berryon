import { sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { db } from "../db";
import { createTestProject, createTestUser } from "../test/setup";
import { agentChatRateLimit } from "./agent-chat-rate-limit";

it("checks only the user's runs in the sliding hour and reports when capacity opens", async () => {
  const account = await createTestUser();
  const other = await createTestUser();
  const project = await createTestProject(account.id);
  await db.execute(sql`insert into agent_runs (user_id, project_id, created_at)
    select ${account.id}, ${project.id}, now() - interval '61 minutes' from generate_series(1,30)`);
  expect(await agentChatRateLimit(account.id)).toBeNull();
  await db.execute(sql`insert into agent_runs (user_id, project_id, created_at)
    select ${account.id}, ${project.id}, now() - interval '59 minutes' from generate_series(1,30)`);
  expect(await agentChatRateLimit(other.id)).toBeNull();
  const limit = await agentChatRateLimit(account.id);
  expect(limit?.retryAfterSeconds).toBeGreaterThan(55);
  expect(limit?.retryAfterSeconds).toBeLessThanOrEqual(61);
});
