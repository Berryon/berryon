import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(import.meta.dirname, "../../drizzle/0021_agent_conversation_links.sql"),
  "utf8",
);

describe("agent conversation links migration", () => {
  it("bounds locks and statements for the transactional migrator", () => {
    expect(migration).toMatch(/^SET LOCAL lock_timeout = '5s';/);
    expect(migration).toContain("SET LOCAL statement_timeout = '60s';");
    expect(migration).not.toContain("CONCURRENTLY");
  });

  it("adds both message foreign keys without an unbounded initial table scan", () => {
    for (const constraint of [
      "agent_runs_user_message_id_agent_messages_id_fk",
      "agent_runs_assistant_message_id_agent_messages_id_fk",
    ]) {
      expect(migration).toMatch(new RegExp(`ADD CONSTRAINT "${constraint}"[^;]*NOT VALID;`));
      expect(migration).toContain(`VALIDATE CONSTRAINT "${constraint}";`);
    }
  });

  it("creates the four Task 1 production query indexes", () => {
    const indexNames = [
      "agent_runs_created_id_idx",
      "agent_runs_user_message_id_idx",
      "agent_runs_assistant_message_id_idx",
      "agent_messages_project_created_id_idx",
    ];

    expect(migration.match(/CREATE INDEX/g)).toHaveLength(indexNames.length);
    for (const indexName of indexNames) {
      expect(migration).toContain(`CREATE INDEX "${indexName}"`);
    }
  });
});
