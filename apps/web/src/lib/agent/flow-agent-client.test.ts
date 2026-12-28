import assert from "node:assert/strict";
import test, { afterEach, beforeEach } from "node:test";
import { useAgentStore } from "@/stores/use-agent-store";
import { FlowAgentRequestError, sendFlowAgentMessage } from "./flow-agent-client";

const projectId = "11111111-1111-4111-8111-111111111111";
const originalFetch = globalThis.fetch;
let submissions: string[] = [];
let respond: () => Response | Promise<Response>;

const send = () =>
  sendFlowAgentMessage({
    userId: "user",
    message: "Build a storyboard",
    graph: { nodes: [], edges: [], selectedNodeIds: [] },
    host: {
      projectId,
      execute: () => {
        throw new Error("No edit expected");
      },
    },
  });

beforeEach(() => {
  submissions = [];
  useAgentStore.setState({ activeProjectId: projectId, chatHistory: [], isWorking: false });
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    submissions.push(JSON.parse(String(init?.body)).clientSubmissionId);
    return respond();
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("a lost response retries the same submission, a rejected one starts afresh", async () => {
  respond = () => Promise.reject(new TypeError("network"));
  await assert.rejects(send());
  respond = () => Response.json({ error: { message: "Busy" } }, { status: 429 });
  await assert.rejects(send(), (error) => {
    assert.ok(error instanceof FlowAgentRequestError);
    assert.equal(error.status, 429);
    return true;
  });
  await assert.rejects(send());
  assert.equal(submissions[0], submissions[1]);
  assert.notEqual(submissions[1], submissions[2]);
});

test("a failed send leaves no messages behind and unlocks the composer", async () => {
  respond = () => Response.json({ error: { message: "Down" } }, { status: 503 });
  await assert.rejects(send());
  assert.deepEqual(useAgentStore.getState().chatHistory, []);
  assert.equal(useAgentStore.getState().isWorking, false);
});

test("a submission the server already ran is reported, not repeated", async () => {
  respond = () =>
    Response.json({ success: true, data: { runId: "run", duplicate: true, status: "completed" } });
  assert.equal(await send(), "duplicate");
  assert.equal(submissions.length, 1);
  assert.deepEqual(useAgentStore.getState().chatHistory, []);
});
