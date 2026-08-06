import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import {
  createAgentMessagePageQuery,
  createRecentAgentMessageHistoryQuery,
  loadAgentMessagePage,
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

  it("builds an index-aligned keyset query for older pages", () => {
    const query = createAgentMessagePageQuery(testProject.id, {
      direction: "older",
      cursor: {
        createdAt: "2026-01-02T00:00:00.000Z",
        id: "00000000-0000-0000-0000-000000000015",
      },
      limit: 21,
    }).toSQL();

    expect(query.sql).toContain(
      'order by "agent_messages"."created_at" desc, "agent_messages"."id" desc',
    );
    expect(query.sql).toContain(
      '("agent_messages"."created_at", "agent_messages"."id") < ($2::timestamptz, $3::uuid)',
    );
    expect(query.params).toEqual([
      testProject.id,
      "2026-01-02T00:00:00.000Z",
      "00000000-0000-0000-0000-000000000015",
      21,
    ]);
  });

  it("builds an index-aligned keyset query for newer pages", () => {
    const query = createAgentMessagePageQuery(testProject.id, {
      direction: "newer",
      cursor: {
        createdAt: "2026-01-02T00:00:00.000Z",
        id: "00000000-0000-0000-0000-000000000015",
      },
      limit: 21,
    }).toSQL();

    expect(query.sql).toContain(
      'order by "agent_messages"."created_at" asc, "agent_messages"."id" asc',
    );
    expect(query.sql).toContain(
      '("agent_messages"."created_at", "agent_messages"."id") > ($2::timestamptz, $3::uuid)',
    );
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

  it("loads the newest page first and pages further back with keyset cursors", async () => {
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

    const firstPage = await loadAgentMessagePage(testProject.id, { direction: "older" });

    expect(firstPage.messages).toHaveLength(20);
    expect(firstPage.hasMore).toBe(true);
    expect(firstPage.messages[0]?.content).toEqual([{ type: "text", content: "Message 10" }]);
    expect(firstPage.messages.at(-1)?.content).toEqual([{ type: "text", content: "Message 29" }]);
    expect(firstPage.nextCursor).toEqual({
      createdAt: firstPage.messages[0]!.createdAt.toISOString(),
      id: firstPage.messages[0]!.id,
    });

    const olderPage = await loadAgentMessagePage(testProject.id, {
      direction: "older",
      cursor: firstPage.nextCursor,
    });

    expect(olderPage.messages).toHaveLength(10);
    expect(olderPage.hasMore).toBe(false);
    expect(olderPage.nextCursor).toBeNull();
    expect(olderPage.messages[0]?.content).toEqual([{ type: "text", content: "Message 00" }]);
    expect(olderPage.messages.at(-1)?.content).toEqual([{ type: "text", content: "Message 09" }]);
  });

  it("pages forward through newer messages from an older cursor", async () => {
    const database = getDb();
    await database.execute(sql`
      INSERT INTO "agent_messages" (project_id, user_id, role, content, created_at)
      SELECT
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
        TIMESTAMPTZ '2026-01-01 00:00:00+00' + sequence * INTERVAL '1 second'
      FROM generate_series(0, 29) AS sequence
    `);

    const firstPage = await loadAgentMessagePage(testProject.id, { direction: "older" });
    const cursorMessage = firstPage.messages[14]!;
    const newerPage = await loadAgentMessagePage(testProject.id, {
      direction: "newer",
      cursor: { createdAt: cursorMessage.createdAt.toISOString(), id: cursorMessage.id },
      limit: 10,
    });

    expect(newerPage.messages).toHaveLength(5);
    expect(newerPage.hasMore).toBe(false);
    expect(newerPage.nextCursor).toBeNull();
    expect(newerPage.messages[0]?.id).toBe(firstPage.messages[15]!.id);
    expect(newerPage.messages[0]?.content).toEqual([{ type: "text", content: "Message 25" }]);
    expect(newerPage.messages.at(-1)?.content).toEqual([{ type: "text", content: "Message 29" }]);
  });

  it("uses message id as the tie-breaker across keyset pages", async () => {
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

    const firstPage = await loadAgentMessagePage(testProject.id, { direction: "older" });
    const olderPage = await loadAgentMessagePage(testProject.id, {
      direction: "older",
      cursor: firstPage.nextCursor,
    });

    expect(firstPage.messages).toHaveLength(20);
    expect(firstPage.messages[0]?.id).toBe("00000000-0000-0000-0000-000000000001");
    expect(firstPage.messages.at(-1)?.id).toBe("00000000-0000-0000-0000-000000000020");
    expect(olderPage.messages).toHaveLength(1);
    expect(olderPage.messages[0]?.id).toBe("00000000-0000-0000-0000-000000000000");
    expect(olderPage.hasMore).toBe(false);
  });

  it("clamps invalid page limits and tolerates a missing cursor", async () => {
    const page = await loadAgentMessagePage(testProject.id, {
      direction: "older",
      limit: 999,
    });
    expect(page.messages).toEqual([]);
    expect(page.hasMore).toBe(false);
    expect(page.nextCursor).toBeNull();
  });
});
