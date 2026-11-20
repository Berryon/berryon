import assert from "node:assert/strict";
import test from "node:test";
import type { AgentQuestion } from "@repo/shared";
import type { Editor } from "tldraw";
import { env } from "@/env";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import {
  AgentQuestionError,
  answerAgentQuestion,
  continueAgentQuestion,
  refreshAgentQuestion,
} from "./agent-questions";

test("answer conflicts, lost responses, and delivery reconnects reconcile one assistant", async (context) => {
  const owner = {
    projectId: "11111111-1111-4111-8111-111111111111",
    userId: "dev-user-00000000-0000-0000-0000-000000000000",
  };
  const runId = "22222222-2222-4222-8222-222222222222";
  const assistantMessageId = "33333333-3333-4333-8333-333333333333";
  const question: AgentQuestion = {
    id: "44444444-4444-4444-8444-444444444444",
    runId,
    toolCallId: "choose",
    question: { kind: "single", prompt: "Choose a size", options: ["Small", "Large"] },
    status: "pending",
  };
  const editor = {
    getViewportPageBounds: () => ({ x: 0, y: 0, w: 100, h: 100 }),
    getSelectedShapeIds: () => [],
    getCurrentPageShapes: () => [],
  } as unknown as Editor;
  const previousMockSession = env.VITE_DEV_MOCK_SESSION;
  env.VITE_DEV_MOCK_SESSION = true;
  context.after(() => {
    env.VITE_DEV_MOCK_SESSION = previousMockSession;
  });
  useAIStore.setState({ projectId: owner.projectId });
  useAgentStore.getState().setActiveProject(owner.projectId, owner.userId);
  useAgentStore.getState().setEditor(editor);
  const baseMessage = {
    id: assistantMessageId,
    role: "assistant",
    createdAt: new Date().toISOString(),
  };
  const restorePending = () => {
    const store = useAgentStore.getState();
    store.clearHistory();
    store.hydrateMessages(owner.projectId, [
      {
        ...baseMessage,
        content: [{ type: "question", question }],
        run: { runId, status: "awaiting_input" },
      },
    ]);
  };
  restorePending();

  const accepted = { ...question, status: "answered" as const, answer: "Large" };
  const requests: string[] = [];
  const notice = {
    projectId: owner.projectId,
    runId,
    questionId: question.id,
    id: "55555555-5555-4555-8555-555555555555",
  };
  const expiredNotice = { ...notice, id: "66666666-6666-4666-8666-666666666666" };
  let now = 0;
  context.mock.method(performance, "now", () => now);
  const claimIds: string[] = [];
  let lostStream = false;
  context.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const request = JSON.parse(String(init.body));
    assert.equal(request.projectId, owner.projectId);
    assert.equal(request.runId, runId);
    assert.equal(request.questionId, question.id);
    if (url.endsWith("/continue")) {
      requests.push("continue");
      return new Response(
        [
          `event: question_client_delivery\ndata: ${JSON.stringify(notice)}\n\n`,
          `event: question_client_delivery\ndata: ${JSON.stringify(notice)}\n\n`,
          `event: question_client_delivery\ndata: ${JSON.stringify(expiredNotice)}\n\n`,
          `event: done\ndata: ${JSON.stringify({ runId, status: "completed" })}\n\n`,
        ].join(""),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    }
    if (url.endsWith("/claim-delivery")) {
      requests.push("claim");
      if (request.id === expiredNotice.id) {
        now += 100;
        return Response.json({
          data: {
            delivery: {
              event: "action",
              data: '{"_type":"generate_image","prompt":"expired"}',
              remainingMs: 100,
            },
          },
        });
      }
      assert.equal(request.id, notice.id);
      claimIds.push(request.claimId);
      if (claimIds.length === 1) {
        now += 5000;
        throw new TypeError("Connection lost");
      }
      return Response.json({
        data: {
          delivery: {
            event: "action",
            data: '{"_type":"generate_image","prompt":"valid"}',
            remainingMs: 100,
          },
        },
      });
    }
    if (url.endsWith("/answer")) {
      requests.push("answer");
      assert.deepEqual(request.canvasContext.selectedShapeIds, []);
      if (request.answer === "Small") return Response.json({ success: false }, { status: 409 });
      if (lostStream) return new Response("", { headers: { "Content-Type": "text/event-stream" } });
      assert.equal(request.answer, "Large");
    } else {
      assert.ok(url.endsWith("/get"));
      requests.push("get");
    }
    return Response.json({
      success: true,
      data: {
        question: accepted,
        assistantMessageId,
        runStatus: "completed",
        message: { ...baseMessage, content: [{ type: "question", question: accepted }] },
      },
    });
  });

  await assert.rejects(
    answerAgentQuestion(owner, editor, question, "Small"),
    (error) => error instanceof AgentQuestionError && error.status === 409,
  );
  assert.equal(useAgentStore.getState().chatHistory[0].run?.status, "awaiting_input");
  assert.deepEqual((await refreshAgentQuestion(owner, question))?.question, accepted);
  assert.equal(useAgentStore.getState().chatHistory.length, 1);
  assert.equal(useAgentStore.getState().chatHistory[0].run?.status, "completed");

  restorePending();
  lostStream = true;
  await assert.rejects(answerAgentQuestion(owner, editor, question, "Large"), /acknowledge/);
  assert.equal(useAgentStore.getState().chatHistory[0].run?.status, "awaiting_input");
  assert.deepEqual((await refreshAgentQuestion(owner, question))?.question, accepted);

  restorePending();
  lostStream = false;
  await answerAgentQuestion(owner, editor, question, "Large");
  assert.equal(useAgentStore.getState().chatHistory.length, 1);
  assert.equal(useAgentStore.getState().chatHistory[0].run?.status, "completed");

  restorePending();
  useAgentStore.getState().appendNewerMessages(
    owner.projectId,
    [
      {
        ...baseMessage,
        content: [{ type: "question", question: accepted }],
        run: { runId, status: "running" },
      },
    ],
    owner.userId,
  );
  await continueAgentQuestion(owner, editor, accepted);
  assert.equal(useAgentStore.getState().chatHistory[0].run?.status, "completed");
  assert.equal(claimIds.length, 2);
  assert.equal(claimIds[0], claimIds[1]);
  assert.deepEqual(useAgentStore.getState().lastExecutedActions, [
    { _type: "generate_image", prompt: "valid" },
  ]);

  useAIStore.setState({ projectId: "other-project" });
  await answerAgentQuestion(owner, editor, question, "Small");
  await refreshAgentQuestion(owner, question);
  assert.deepEqual(requests, [
    "answer",
    "get",
    "answer",
    "get",
    "answer",
    "continue",
    "claim",
    "claim",
    "claim",
  ]);
});
