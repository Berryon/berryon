import { beforeEach, describe, expect, it, vi } from "vitest";

const execute = vi.fn();
const logError = vi.fn();

vi.mock("./index", () => ({ getDb: () => ({ execute }) }));
vi.mock("../lib/logger", () => ({ appLogger: { error: logError } }));

const { inspectDevDatabase, warnIfDevDatabaseNotReady } = await import("./dev-preflight");
const journal = await import("../../drizzle/meta/_journal.json");
const expected = journal.entries.length;

describe("dev database preflight", () => {
  beforeEach(() => {
    execute.mockReset();
    logError.mockReset();
  });

  it("reports an unreachable database with the driver error code", async () => {
    const refused = Object.assign(new Error(""), { code: "ECONNREFUSED" });
    execute.mockRejectedValueOnce(new Error("Failed query", { cause: refused }));

    await expect(inspectDevDatabase()).resolves.toEqual({
      kind: "unreachable",
      detail: "ECONNREFUSED",
    });
  });

  it("reports pending migrations when the migration table is missing", async () => {
    execute.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("relation does not exist"));

    await expect(inspectDevDatabase()).resolves.toEqual({ kind: "pending", applied: 0, expected });
  });

  it("reports pending migrations when fewer are applied than the journal lists", async () => {
    execute.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: String(expected - 2) }]);

    await expect(inspectDevDatabase()).resolves.toEqual({
      kind: "pending",
      applied: expected - 2,
      expected,
    });
  });

  it("stays quiet when every migration is applied", async () => {
    execute.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: expected }]);

    await warnIfDevDatabaseNotReady();

    expect(logError).not.toHaveBeenCalled();
  });

  it("logs the setup command without exposing the database password", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://postgres:secret@localhost:5435/berryon");
    execute.mockRejectedValueOnce(
      Object.assign(new Error("connect failed"), { code: "ECONNREFUSED" }),
    );

    await warnIfDevDatabaseNotReady();

    const message = String(logError.mock.calls[0]?.[1]);
    expect(message).toContain("pnpm dev:setup");
    expect(message).toContain("postgres:***@localhost:5435");
    expect(message).not.toContain("secret");
    vi.unstubAllEnvs();
  });
});
