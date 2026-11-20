import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/pg-proxy";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  claimQuestionClientDelivery,
  listQuestionClientDeliveries,
  questionResponseStream,
} from "./question-client-delivery";

const scope = {
  userId: "user-1",
  projectId: randomUUID(),
  runId: randomUUID(),
  questionId: randomUUID(),
};
const action = {
  event: "action",
  data: JSON.stringify({
    _type: "update_script",
    runId: scope.runId,
    projectId: scope.projectId,
    toolCallId: "append-1",
    shapeId: "shape:script",
    mode: "append",
    content: "One extra line",
  }),
};
const client = () => ({ aborted: false, onAbort: vi.fn(), writeSSE: vi.fn(async () => {}) });

// The in-memory driver records actual Drizzle SQL while keeping this suite off shared PostgreSQL.
const driver = vi.fn(
  async (_query: string, _params: unknown[]): Promise<{ rows: unknown[][] }> => ({
    rows: [],
  }),
);
const sqlDb = drizzle(driver);
const database = {
  select: sqlDb.select.bind(sqlDb),
  transaction: async <T>(work: (tx: typeof sqlDb) => Promise<T>) => work(sqlDb),
};
vi.mock("../../db", () => ({
  get db() {
    return database;
  },
}));

let terminal = false;
let active = true;
beforeEach(() => {
  let persisted = "[]";
  terminal = false;
  active = true;
  driver.mockReset();
  driver.mockImplementation(async (query, params) => {
    if (query.startsWith('update "agent_run_questions"')) {
      expect(params[1]).toBe(scope.questionId);
      persisted = String(params[0]);
      return { rows: [] };
    }
    if (query.includes('from "agent_events"')) {
      expect(params.slice(0, 5)).toEqual([
        scope.runId,
        scope.projectId,
        scope.userId,
        "tool_status",
        "append-1",
      ]);
      return { rows: terminal ? [[randomUUID()]] : [] };
    }
    if (query.includes('from "agent_run_questions"')) {
      const validScope = [scope.questionId, scope.runId, scope.projectId, scope.userId].every(
        (id, i) => params[i] === id,
      );
      expect(params.slice(4)).toEqual(["running", "answered", true, 1]);
      return { rows: validScope && active ? [[JSON.parse(persisted), "session-A"]] : [] };
    }
    throw new Error(`Unexpected query: ${query}`);
  });
});
afterEach(() => vi.useRealTimers());

describe("question continuation client delivery", () => {
  it("recovers an append lost during SSE send, without executing it in two tabs or after ACK", async () => {
    vi.useFakeTimers();
    const broken = client();
    broken.writeSSE.mockRejectedValueOnce(new Error("connection reset"));
    await questionResponseStream(scope, broken).writeSSE(action);
    const [notice] = await listQuestionClientDeliveries(scope);
    expect(notice).toEqual({
      id: expect.any(String),
      questionId: scope.questionId,
      runId: scope.runId,
      projectId: scope.projectId,
    });
    expect(broken.writeSSE).toHaveBeenCalledWith({
      event: "question_client_delivery",
      data: JSON.stringify(notice),
    });
    expect(JSON.stringify(notice)).not.toContain("One extra line");
    const elsewhere = { ...scope, userId: "user-2" };
    expect(await listQuestionClientDeliveries(elsewhere)).toEqual([]);
    expect(await claimQuestionClientDelivery(elsewhere, notice.id, "tab-A")).toBeNull();
    expect(await claimQuestionClientDelivery(scope, notice.id, "tab-A")).toEqual({
      ...action,
      remainingMs: 30_000,
    });
    // A lost HTTP claim response can be retrieved with the same token.
    vi.advanceTimersByTime(29_999);
    expect(await claimQuestionClientDelivery(scope, notice.id, "tab-A")).toEqual({
      ...action,
      remainingMs: 1,
    });
    expect(await claimQuestionClientDelivery(scope, notice.id, "tab-B")).toBeNull();
    expect(await listQuestionClientDeliveries(scope)).toEqual([]);
    terminal = true;
    expect(await claimQuestionClientDelivery(scope, notice.id, "tab-A")).toBeNull();
    expect(
      driver.mock.calls.some(([query]) => query.includes('for update of "agent_run_questions"')),
    ).toBe(true);
  });

  it("recovers a clearance emitted after disconnect only for the session the runtime is awaiting", async () => {
    vi.useFakeTimers();
    const lost = { ...client(), aborted: true };
    const clearance = {
      event: "generation_clearance_required",
      data: JSON.stringify({ toolName: "generate_image" }),
    };
    await questionResponseStream(scope, lost).writeSSE(clearance);
    expect(lost.writeSSE).not.toHaveBeenCalled();
    const [notice] = await listQuestionClientDeliveries(scope);
    expect(await claimQuestionClientDelivery(scope, notice.id, "tab-B", "session-B")).toBeNull();
    expect(await claimQuestionClientDelivery(scope, notice.id, "tab-A", "session-A")).toEqual({
      ...clearance,
      remainingMs: 90_000,
    });
  });

  it("retains one dispatch per tool call and never offers expired or inactive edits", async () => {
    vi.useFakeTimers();
    const stream = questionResponseStream(scope, client());
    await stream.writeSSE(action);
    await stream.writeSSE(action);
    const notices = await listQuestionClientDeliveries(scope);
    expect(notices).toHaveLength(1);
    active = false;
    expect(await claimQuestionClientDelivery(scope, notices[0].id, "tab-A")).toBeNull();
    active = true;
    vi.advanceTimersByTime(30_000);
    expect(await listQuestionClientDeliveries(scope)).toEqual([]);
    expect(await claimQuestionClientDelivery(scope, notices[0].id, "tab-A")).toBeNull();
  });

  it("drops a claim that expires while the database commits", async () => {
    vi.useFakeTimers();
    await questionResponseStream(scope, client()).writeSSE(action);
    const [notice] = await listQuestionClientDeliveries(scope);
    const commit = vi.spyOn(database, "transaction").mockImplementationOnce(async (work) => {
      const claimed = await work(sqlDb);
      vi.advanceTimersByTime(30_000);
      return claimed;
    });
    try {
      expect(await claimQuestionClientDelivery(scope, notice.id, "tab-A")).toBeNull();
    } finally {
      commit.mockRestore();
    }
  });

  it("preserves ordinary stream events and rejects uncorrelated canvas actions before transport", async () => {
    const connected = client();
    const stream = questionResponseStream(scope, connected);
    const message = { event: "message_delta", data: '{"text":"hello"}' };
    await stream.writeSSE(message);
    expect(connected.writeSSE).toHaveBeenCalledWith(message);
    const foreign = {
      event: "action",
      data: JSON.stringify({ ...JSON.parse(action.data), runId: randomUUID() }),
    };
    await expect(stream.writeSSE(foreign)).rejects.toThrow("does not belong");
    expect(connected.writeSSE).toHaveBeenCalledTimes(1);
    expect(driver).not.toHaveBeenCalled();
  });
});
