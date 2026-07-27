import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import {
  createAgentMessageHistoryQuery,
  createRecentAgentMessageHistoryQuery,
  loadAgentMessageHistory,
  loadRecentAgentMessageHistory,
} from "./message-history";

describe("agent message history", () => {
  let testUser: { id: string };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    testUser = await createTestUser();
    testProject = await createTestProject(testUser.id);
  });

  it("builds an index-aligned bounded query for prompt history", () => {
    const query = createRecentAgentMessageHistoryQuery(testProject.id).toSQL();

    expect(query.sql).toContain(
      'order by "agent_messages"."created_at" desc, "agent_messages"."id" desc limit $2',
    );
    expect(query.params).toEqual([testProject.id, 20]);
  });

  it("builds a stable unbounded query for full history", () => {
    const query = createAgentMessageHistoryQuery(testProject.id).toSQL();

    expect(query.sql).toContain(
      'order by "agent_messages"."created_at" asc, "agent_messages"."id" asc',
    );
    expect(query.sql).not.toContain(" limit ");
    expect(query.params).toEqual([testProject.id]);
  });

  it("loads only the newest 20 prompt messages in chronological order", async () => {
    const database = getDb();
    await database.execute(sql`
      INSERT INTO "agent_messages" (project_id, user_id, role, content, created_at)
      SELECT
        ${testProject.id},
        ${testUser.id},
        CASE WHEN sequence % 2 = 0 THEN 'user' ELSE 'assistant' END,
        jsonb_build_array(
          jsonb_build_object(
            'type',
            'text',
            'content',
            'Message ' || lpad(sequence::text, 2, '0')
          )
        ),
        TIMESTAMPTZ '2026-01-01 00:00:00+00' + sequence * INTERVAL '1 second'
      FROM generate_series(0, 29) AS sequence
    `);

    const history = await loadRecentAgentMessageHistory(testProject.id);

    expect(history).toHaveLength(20);
    expect(history[0]?.content).toEqual([{ type: "text", content: "Message 10" }]);
    expect(history.at(-1)?.content).toEqual([{ type: "text", content: "Message 29" }]);
  });

  it("uses message id as the tie-breaker when selecting the newest prompt messages", async () => {
    const database = getDb();
    await database.execute(sql`
      INSERT INTO "agent_messages" (id, project_id, user_id, role, content, created_at)
      SELECT
        (
          '00000000-0000-0000-0000-' ||
          lpad(sequence::text, 12, '0')
        )::uuid,
        ${testProject.id},
        ${testUser.id},
        'user',
        jsonb_build_array(
          jsonb_build_object(
            'type',
            'text',
            'content',
            'Message ' || lpad(sequence::text, 2, '0')
          )
        ),
        TIMESTAMPTZ '2026-01-01 00:00:00+00'
      FROM generate_series(0, 20) AS sequence
      ORDER BY sequence DESC
    `);

    const history = await loadRecentAgentMessageHistory(testProject.id);

    expect(history).toHaveLength(20);
    expect(history[0]?.content).toEqual([{ type: "text", content: "Message 01" }]);
    expect(history.at(-1)?.content).toEqual([{ type: "text", content: "Message 20" }]);
  });

  it("loads full history in stable chronological order", async () => {
    const database = getDb();
    await database.execute(sql`
      INSERT INTO "agent_messages" (id, project_id, user_id, role, content, created_at)
      VALUES
        (
          '00000000-0000-0000-0000-000000000003',
          ${testProject.id},
          ${testUser.id},
          'user',
          '[{"type":"text","content":"Message 03"}]'::jsonb,
          TIMESTAMPTZ '2026-01-01 00:00:00+00'
        ),
        (
          '00000000-0000-0000-0000-000000000002',
          ${testProject.id},
          ${testUser.id},
          'assistant',
          '[{"type":"text","content":"Message 02"}]'::jsonb,
          TIMESTAMPTZ '2026-01-01 00:00:00+00'
        ),
        (
          '00000000-0000-0000-0000-000000000001',
          ${testProject.id},
          ${testUser.id},
          'user',
          '[{"type":"text","content":"Message 01"}]'::jsonb,
          TIMESTAMPTZ '2026-01-01 00:00:00+00'
        )
    `);

    const history = await loadAgentMessageHistory(testProject.id);

    expect(history.map((message) => message.id)).toEqual([
      "00000000-0000-0000-0000-000000000001",
      "00000000-0000-0000-0000-000000000002",
      "00000000-0000-0000-0000-000000000003",
    ]);
  });
});
