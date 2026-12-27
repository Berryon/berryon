import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import {
  AGENT_DELIVERABLE_SKILL_IDS,
  type AgentRunStatus,
  type AgentSteerInput,
} from "@repo/shared";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { act } = await import("react");
const { renderHook, cleanup, waitFor } = await import("@testing-library/react");
const { env } = await import("@/env");
const { acknowledgeFirstPurchase } = await import("@/lib/first-purchase-policy");
const { serializeComposerDocument } = await import("@/components/canvas/chat-composer-document");
const { useAIStore } = await import("@/stores/use-ai-store");
const { useAgentStore } = await import("@/stores/use-agent-store");
const { hydrateAppendQueue, updateAppendQueue, useAgentAppendQueue, createAppendItem } =
  await import("@/stores/agent-append-queue");
const { useAgentAppendCoordinator } = await import("./use-agent-append-coordinator");
const userId = "dev-user-00000000-0000-0000-0000-000000000000";
const projectId = "00000000-0000-4000-8000-000000000001";
const editor = {
  getViewportPageBounds: () => ({ x: 0, y: 0, w: 100, h: 100 }),
  getSelectedShapeIds: () => [],
  getCurrentPageShapes: () => [],
} as unknown as Editor;
const snapshot = (text: string) => ({
  document: serializeComposerDocument({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  }),
  moodboardId: null,
});
type Stream = {
  runId: string;
  controller: ReadableStreamDefaultController<Uint8Array>;
  closed: boolean;
  status: AgentRunStatus;
};
const encoder = new TextEncoder();
let streams: Stream[] = [];
let requests: Array<{
  clientSubmissionId: string;
  content: Array<{ content: string }>;
  generationOverrides?: unknown;
}> = [];
let steerInputs: AgentSteerInput[] = [];
const originalFetch = globalThis.fetch;
const originalMockSession = env.VITE_DEV_MOCK_SESSION;
const emit = (stream: Stream, event: string, data: object) =>
  stream.controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
function finish(stream: Stream, status: Exclude<AgentRunStatus, "running">) {
  stream.status = status;
  emit(stream, "done", {
    runId: stream.runId,
    status,
    ...(status === "blocked"
      ? {
          reason: {
            code: "INSUFFICIENT_BALANCE",
            requiredMicroUsd: 1_500_000,
            balanceMicroUsd: 250_000,
          },
        }
      : {}),
  });
  stream.closed = true;
  stream.controller.close();
}
beforeEach(() => {
  hydrateAppendQueue(null);
  localStorage.clear();
  env.VITE_DEV_MOCK_SESSION = true;
  acknowledgeFirstPurchase(userId);
  useAIStore.setState({ projectId });
  useAgentStore.setState({
    activeProjectId: projectId,
    activeRequestId: null,
    activeRunId: null,
    abortController: null,
    isWorking: false,
    chatHistory: [],
    chatComposerMode: "agent",
    chatAutoModel: true,
  });
  streams = [];
  requests = [];
  steerInputs = [];
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("/messages?"))
      return Response.json({
        success: true,
        data: {
          messages: streams.map((stream) => ({
            id: stream.runId,
            role: "assistant",
            content: [],
            createdAt: new Date().toISOString(),
            run: { runId: stream.runId, status: stream.status },
          })),
          hasMore: false,
          nextCursor: null,
        },
      });
    const body = JSON.parse(String(init?.body));
    if (String(url).endsWith("/steer/list")) {
      const status = streams.find((stream) => stream.runId === body.runId)?.status ?? "cancelled";
      return Response.json({
        success: true,
        data: {
          runId: body.runId,
          status,
          acceptsSteering: status === "running",
          inputs: steerInputs.filter((input) => input.runId === body.runId),
        },
      });
    }
    if (String(url).endsWith("/steer/submit")) {
      const input: AgentSteerInput = {
        id: crypto.randomUUID(),
        runId: body.runId,
        clientSubmissionId: body.clientSubmissionId,
        status: "accepted",
        content: body.content,
        userMessageId: null,
        createdAt: new Date().toISOString(),
        appliedAt: null,
      };
      steerInputs.push(input);
      return Response.json({ success: true, data: { input, duplicate: false } });
    }
    requests.push(body);
    const runId = `00000000-0000-4000-8000-${String(requests.length + 1).padStart(12, "0")}`;
    let stream: Stream;
    const responseBody = new ReadableStream<Uint8Array>({
      start(controller) {
        stream = { runId, controller, closed: false, status: "running" };
        streams.push(stream);
        emit(stream, "run_started", { runId });
      },
    });
    init?.signal?.addEventListener(
      "abort",
      () => {
        if (!stream.closed) {
          stream.closed = true;
          stream.status = "cancelled";
          stream.controller.error(new DOMException("Aborted", "AbortError"));
        }
      },
      { once: true },
    );
    return new Response(responseBody, { headers: { "Content-Type": "text/event-stream" } });
  };
});
afterEach(async () => {
  cleanup();
  for (const stream of streams)
    if (!stream.closed) {
      stream.closed = true;
      stream.controller.close();
    }
  await Promise.resolve();
  globalThis.fetch = originalFetch;
});
after(() => {
  env.VITE_DEV_MOCK_SESSION = originalMockSession;
  dom.restore();
});

function mount() {
  return renderHook(() => useAgentAppendCoordinator({ userId, projectId, editor, enabled: true }));
}

test("only explicit completed drains one FIFO head; failure pauses the remaining queue", async () => {
  const hook = mount();
  let first: Promise<void> = Promise.resolve();
  await act(async () => {
    first = hook.result.current.submitDraft({
      snapshot: snapshot("first"),
      intent: "queue",
      onCaptured() {},
    });
  });
  await waitFor(() => assert.equal(streams.length, 1));
  await act(async () => {
    await hook.result.current.submitDraft({
      snapshot: snapshot("second"),
      intent: "queue",
      onCaptured() {},
    });
    await hook.result.current.submitDraft({
      snapshot: snapshot("third"),
      intent: "queue",
      onCaptured() {},
    });
  });
  assert.equal(requests.length, 1);
  await act(async () => {
    finish(streams[0], "completed");
  });
  await waitFor(() => assert.equal(requests.length, 2));
  assert.equal(requests[1].content[0].content, "second");
  await act(async () => {
    finish(streams[1], "failed");
    await first;
  });
  assert.equal(requests.length, 2);
  assert.equal(hook.result.current.items[0].snapshot.document.text, "third");
  assert.equal(hook.result.current.pauseReason, "failed");
});

test("EOF after acceptance never advances FIFO", async () => {
  const hook = mount();
  let first: Promise<void> = Promise.resolve();
  await act(async () => {
    first = hook.result.current.submitDraft({
      snapshot: snapshot("first"),
      intent: "queue",
      onCaptured() {},
    });
  });
  await waitFor(() => assert.equal(streams.length, 1));
  await act(async () => {
    await hook.result.current.submitDraft({
      snapshot: snapshot("second"),
      intent: "queue",
      onCaptured() {},
    });
  });
  await act(async () => {
    streams[0].closed = true;
    streams[0].controller.close();
    await first;
  });
  assert.equal(requests.length, 1);
  assert.equal(hook.result.current.items.length, 1);
  assert.equal(hook.result.current.pauseReason, "disconnected");
  assert.equal(hook.result.current.pendingSubmission?.snapshot.document.text, "first");
  streams[0].status = "cancelled";
  await act(async () => {
    await hook.result.current.reconcile();
  });
  assert.equal(hook.result.current.pendingSubmission, null);
  assert.equal(hook.result.current.pauseReason, "disconnected");
  assert.equal(requests.length, 1);
});

test("uncertain ordinary sends retry only through explicit resume with the same identity", async () => {
  const hook = mount();
  const fetchStream = globalThis.fetch;
  let attemptedId = "";
  globalThis.fetch = async (_url, init) => {
    attemptedId = JSON.parse(String(init?.body)).clientSubmissionId;
    throw new TypeError("Network lost");
  };
  await act(async () => {
    await hook.result.current.submitDraft({
      snapshot: snapshot("first"),
      intent: "queue",
      onCaptured() {},
    });
  });
  assert.equal(hook.result.current.items[0].status, "uncertain");
  assert.equal(hook.result.current.items[0].clientSubmissionId, attemptedId);
  globalThis.fetch = fetchStream;
  let resumed: Promise<void> = Promise.resolve();
  await act(async () => {
    resumed = hook.result.current.resume();
  });
  await waitFor(() => assert.equal(requests.length, 1));
  assert.equal(requests[0].clientSubmissionId, attemptedId);
  await act(async () => {
    finish(streams[0], "completed");
    await resumed;
  });
  assert.equal(hook.result.current.items.length, 0);
});

test("reload of an unacknowledged active snapshot remains paused and resumes with its original id", async () => {
  const owner = { userId, projectId };
  hydrateAppendQueue(owner);
  const item = createAppendItem(snapshot("restored"));
  updateAppendQueue(owner, (state) => ({ ...state, activeSubmission: item }));
  hydrateAppendQueue(null);
  const hook = mount();
  assert.equal(hook.result.current.pauseReason, "reloaded");
  assert.equal(requests.length, 0);
  let resumed: Promise<void> = Promise.resolve();
  await act(async () => {
    resumed = hook.result.current.resume();
  });
  await waitFor(() => assert.equal(requests.length, 1));
  assert.equal(requests[0].clientSubmissionId, item.clientSubmissionId);
  await act(async () => {
    finish(streams[0], "completed");
    await resumed;
  });
  assert.equal(useAgentAppendQueue.getState().activeSubmission, null);
});

test("editing holds the FIFO head until save or cancel after matching completion", async () => {
  const hook = mount();
  let first: Promise<void> = Promise.resolve();
  await act(async () => {
    first = hook.result.current.submitDraft({
      snapshot: snapshot("first"),
      intent: "queue",
      onCaptured() {},
    });
  });
  await waitFor(() => assert.equal(streams.length, 1));
  await act(async () => {
    await hook.result.current.submitDraft({
      snapshot: snapshot("second"),
      intent: "queue",
      onCaptured() {},
    });
  });
  hook.result.current.setEditingItem(hook.result.current.items[0].id);
  await act(async () => {
    finish(streams[0], "completed");
    await first;
  });
  assert.equal(requests.length, 1);
  await act(async () => {
    hook.result.current.setEditingItem(null);
  });
  await waitFor(() => assert.equal(requests.length, 2));
  await act(async () => {
    finish(streams[1], "completed");
  });
});

test("cancelled, blocked, and limit results preserve queued content without advancing", async () => {
  for (const status of ["cancelled", "blocked", "limit_reached"] as const) {
    const hook = mount();
    let first: Promise<void> = Promise.resolve();
    const before = requests.length;
    await act(async () => {
      first = hook.result.current.submitDraft({
        snapshot: snapshot("first"),
        intent: "queue",
        onCaptured() {},
      });
    });
    await waitFor(() => assert.equal(requests.length, before + 1));
    await act(async () => {
      await hook.result.current.submitDraft({
        snapshot: snapshot("second"),
        intent: "queue",
        onCaptured() {},
      });
    });
    await act(async () => {
      finish(streams[streams.length - 1], status);
      await first;
    });
    assert.equal(requests.length, before + 1);
    assert.equal(hook.result.current.items.at(-1)?.snapshot.document.text, "second");
    assert.equal(hook.result.current.pauseReason, status === "cancelled" ? "stopped" : status);
    hook.unmount();
    hydrateAppendQueue(null);
    localStorage.clear();
  }
});

test("SSE application before HTTP acceptance stays applied and does not exhaust future capacity", async () => {
  const hook = mount();
  let first: Promise<void> = Promise.resolve();
  await act(async () => {
    first = hook.result.current.submitDraft({
      snapshot: snapshot("first"),
      intent: "queue",
      onCaptured() {},
    });
  });
  await waitFor(() => assert.equal(streams.length, 1));
  const baseFetch = globalThis.fetch;
  let accept: (response: Response) => void = () => {};
  let submitted = false;
  globalThis.fetch = async (url, init) => {
    if (!String(url).endsWith("/steer/submit")) return baseFetch(url, init);
    submitted = true;
    return new Promise<Response>((resolve) => {
      accept = resolve;
    });
  };
  let steering: Promise<void> = Promise.resolve();
  await act(async () => {
    steering = hook.result.current.submitDraft({
      snapshot: snapshot("steer"),
      intent: "steer",
      onCaptured() {},
    });
  });
  await waitFor(() => assert.equal(submitted, true));
  const input: AgentSteerInput = {
    id: crypto.randomUUID(),
    runId: streams[0].runId,
    clientSubmissionId: hook.result.current.pendingSteers[0].clientSubmissionId,
    status: "accepted",
    content: [{ type: "text", content: "steer" }],
    userMessageId: null,
    createdAt: new Date().toISOString(),
    appliedAt: null,
  };
  await act(async () => {
    emit(streams[0], "steering_applied", {
      inputId: input.id,
      clientSubmissionId: input.clientSubmissionId,
      userMessageId: crypto.randomUUID(),
      stepIndex: 1,
      content: [{ type: "text", content: "steer" }],
      createdAt: new Date().toISOString(),
    });
  });
  await waitFor(() => assert.equal(hook.result.current.pendingSteers[0].status, "applied"));
  await act(async () => {
    accept(Response.json({ success: true, data: { input, duplicate: false } }));
    await steering;
  });
  assert.equal(hook.result.current.pendingSteers[0].status, "applied");
  await act(async () => {
    await hook.result.current.submitDraft({
      snapshot: snapshot("next"),
      intent: "queue",
      onCaptured() {},
    });
  });
  assert.equal(hook.result.current.pendingSteers.length, 0);
  assert.equal(hook.result.current.canSteer, true);
  await act(async () => {
    finish(streams[0], "completed");
  });
  await waitFor(() => assert.equal(streams.length, 2));
  await act(async () => {
    finish(streams[1], "completed");
    await first;
  });
});

test("accepted but unapplied steering becomes explicitly recoverable after cancellation", async () => {
  const hook = mount();
  let first: Promise<void> = Promise.resolve();
  await act(async () => {
    first = hook.result.current.submitDraft({
      snapshot: snapshot("first"),
      intent: "queue",
      onCaptured() {},
    });
  });
  await waitFor(() => assert.equal(streams.length, 1));
  await act(async () => {
    await hook.result.current.submitDraft({
      snapshot: snapshot("unapplied"),
      intent: "steer",
      onCaptured() {},
    });
  });
  assert.equal(hook.result.current.pendingSteers[0].status, "accepted");
  const oldId = hook.result.current.pendingSteers[0].clientSubmissionId;
  await act(async () => {
    finish(streams[0], "cancelled");
    await first;
  });
  await waitFor(() => assert.equal(hook.result.current.pendingSteers[0].terminal, true));
  await act(async () => {
    assert.equal(hook.result.current.requeueSteer(hook.result.current.pendingSteers[0].id), true);
  });
  assert.equal(hook.result.current.items[0].snapshot.document.text, "unapplied");
  assert.notEqual(hook.result.current.items[0].clientSubmissionId, oldId);
  assert.equal(requests.length, 1);
});

test("twenty old applied receipts do not disable steering on a new run", async () => {
  const hook = mount();
  let first: Promise<void> = Promise.resolve();
  await act(async () => {
    first = hook.result.current.submitDraft({
      snapshot: snapshot("first"),
      intent: "queue",
      onCaptured() {},
    });
  });
  await waitFor(() => assert.equal(streams.length, 1));
  const owner = useAgentAppendQueue.getState().owner!;
  await act(async () => {
    updateAppendQueue(owner, (state) => ({
      ...state,
      pendingSteers: Array.from({ length: 20 }, () => ({
        ...createAppendItem(snapshot("old")),
        runId: "00000000-0000-4000-8000-000000000099",
        status: "applied",
      })),
    }));
  });
  assert.equal(hook.result.current.canSteer, true);
  await act(async () => {
    await hook.result.current.submitDraft({
      snapshot: snapshot("new steer"),
      intent: "steer",
      onCaptured() {},
    });
  });
  assert.equal(hook.result.current.pendingSteers.length, 1);
  assert.equal(hook.result.current.pendingSteers[0].status, "accepted");
  await act(async () => {
    finish(streams[0], "cancelled");
    await first;
  });
});

test("concurrent idle submit cannot capture or dispatch the same draft twice", async () => {
  const hook = mount();
  let first: Promise<void> = Promise.resolve();
  let captures = 0;
  await act(async () => {
    first = hook.result.current.submitDraft({
      snapshot: snapshot("same"),
      intent: "queue",
      onCaptured() {
        captures++;
      },
    });
    await hook.result.current.submitDraft({
      snapshot: snapshot("same"),
      intent: "queue",
      onCaptured() {
        captures++;
      },
    });
  });
  await waitFor(() => assert.equal(streams.length, 1));
  assert.equal(captures, 1);
  assert.equal(requests.length, 1);
  await act(async () => {
    finish(streams[0], "completed");
    await first;
  });
});

test("captured Auto preferences stay Auto after the mutable picker changes", async () => {
  const hook = mount();
  const captured = snapshot("auto");
  useAgentStore.setState({ chatAutoModel: false });
  assert.ok(useAgentStore.getState().getChatGenerationOverrides());
  let first: Promise<void> = Promise.resolve();
  await act(async () => {
    first = hook.result.current.submitDraft({
      snapshot: captured,
      intent: "queue",
      onCaptured() {},
    });
  });
  await waitFor(() => assert.equal(streams.length, 1));
  assert.equal(requests[0].generationOverrides, undefined);
  await act(async () => {
    finish(streams[0], "completed");
    await first;
  });
});

const deliverableId = AGENT_DELIVERABLE_SKILL_IDS.at(0);
const handoffSkill = { skillId: deliverableId ?? "photo-to-crayon", title: "Fixture" };

test("an interrupted handoff restores its photo and sends only applicable quote fields once", async () => {
  const { useHomeGenerationDraft } = await import("@/components/canvas/auto-generate-on-mount");
  const { createDefaultGenerationParams, createPendingGenerationDraft } = await import(
    "@/lib/generation-params"
  );
  const { readPendingGenerationDraft, savePendingGenerationDraft } = await import(
    "@/lib/pending-generation-draft-storage"
  );
  const { createHomeComposerDocument } = await import("@/lib/auto-generation-submit");
  const photo = "https://cdn.berryon.ai/uploads/product.png";
  const homeSubmission = {
    clientSubmissionId: crypto.randomUUID(),
    quoteToken: "approved-quote",
    catalogVersion: "1",
    roleBindings: {
      photo: [{ resource: photo, mediaType: "image/png" }],
      points: ["Soft", "Durable"],
    },
  };
  const draft = {
    ...createPendingGenerationDraft("Make five listing images", createDefaultGenerationParams(), {
      referenceImages: [photo],
    }),
    mode: "agent" as const,
    skill: handoffSkill,
    homeSubmission,
  };
  assert.equal(savePendingGenerationDraft(projectId, draft), true);
  let document = createHomeComposerDocument(draft, () => "Product photo");
  const composer = {
    current: {
      getDocument: () => document,
      restore: (restored: typeof document) => {
        document = restored;
      },
    },
  } as Parameters<typeof useHomeGenerationDraft>[0]["composer"];
  const { createInstance } = await import("i18next");
  const { I18nextProvider } = await import("react-i18next");
  const { createElement } = await import("react");
  const i18n = createInstance();
  await i18n.init({
    lng: "en",
    resources: {
      en: { canvas: { chat: { referenceMentionLabel: "Photo {{index}}" } }, projects: {} },
    },
  });
  assert.deepEqual(readPendingGenerationDraft(projectId)?.homeSubmission, homeSubmission);
  const startup = (onSend: () => Promise<void>) =>
    renderHook(() => useHomeGenerationDraft({ projectId, disabled: false, composer, onSend }), {
      wrapper: ({ children }) => createElement(I18nextProvider, { i18n }, children),
    });
  let entered = false;
  const first = startup(async () => {
    assert.equal(readPendingGenerationDraft(projectId)?.autoSubmit, false);
    entered = true;
  });
  await waitFor(() => assert.equal(entered, true));
  first.unmount();
  assert.equal(requests.length, 0);
  const coordinator = mount();
  const second = startup(async () => {
    const restored = readPendingGenerationDraft(projectId);
    assert.deepEqual(restored?.homeSubmission, homeSubmission);
    await coordinator.result.current.submitDraft({
      intent: "queue",
      snapshot: { document, moodboardId: null, homeSubmission: restored?.homeSubmission },
      onCaptured() {},
    });
  });
  await waitFor(() => assert.equal(streams.length, 1));
  await act(async () => finish(streams[0], "completed"));
  assert.equal(requests[0].clientSubmissionId, homeSubmission.clientSubmissionId);
  const request = requests[0] as unknown as {
    selectedSkillId: string;
    roleBindings?: unknown;
    quoteToken?: string;
  };
  assert.equal(request.selectedSkillId, handoffSkill.skillId);
  assert.deepEqual(request.roleBindings, deliverableId ? homeSubmission.roleBindings : undefined);
  assert.equal(request.quoteToken, deliverableId ? homeSubmission.quoteToken : undefined);
  assert.equal(readPendingGenerationDraft(projectId), null);
  second.unmount();
  startup(async () => assert.fail("acknowledged quote was replayed"));
  assert.equal(requests.length, 1);
});

test("lost quoted HTTP acknowledgement reuses the receipt and the hydrated conversation", async () => {
  const { createHomeComposerDocument } = await import("@/lib/auto-generation-submit");
  const { createDefaultGenerationParams } = await import("@/lib/generation-params");
  const homeSubmission = {
    clientSubmissionId: crypto.randomUUID(),
    quoteToken: "approved-quote",
    roleBindings: {
      photo: [{ resource: "https://cdn.berryon.ai/uploads/product.png", mediaType: "image/png" }],
    },
  };
  const document = createHomeComposerDocument(
    {
      mode: "agent",
      skill: handoffSkill,
      homeSubmission,
      prompt: "Make a listing pack",
      params: createDefaultGenerationParams(),
      referenceImages: [homeSubmission.roleBindings.photo[0].resource],
    },
    () => "Product photo",
  );
  const data = { document, homeSubmission, moodboardId: null };
  const runId = crypto.randomUUID();
  const owner = { userId, projectId };
  hydrateAppendQueue(owner);
  updateAppendQueue(owner, (s) => ({ ...s, activeSubmission: createAppendItem(data) }));
  hydrateAppendQueue(null);
  useAgentStore.getState().addMessage("user", "Make a listing pack");
  useAgentStore.getState().appendNewerMessages(projectId, [
    {
      id: runId,
      role: "assistant",
      content: [{ type: "text", content: "Campaign status" }],
      createdAt: new Date().toISOString(),
      run: { runId, status: "completed" },
    },
  ]);
  const before = useAgentStore.getState().chatHistory.map((message) => message.id);
  const origFetch = globalThis.fetch;
  const attempts: string[] = [];
  globalThis.fetch = async (url, init) => {
    if (!String(url).endsWith("/agent/chat")) return origFetch(url, init);
    attempts.push(JSON.parse(String(init?.body)).clientSubmissionId);
    return Response.json({ success: true, data: { duplicate: true, deliverableId: runId, runId } });
  };
  const hook = mount();
  await act(async () =>
    hook.result.current.submitDraft({ intent: "queue", snapshot: data, onCaptured() {} }),
  );
  assert.deepEqual(attempts, [homeSubmission.clientSubmissionId]);
  assert.deepEqual(
    useAgentStore.getState().chatHistory.map((message) => message.id),
    before,
  );
  assert.equal(hook.result.current.items.length, 0);
  assert.equal(hook.result.current.pendingSubmission, null);
});
