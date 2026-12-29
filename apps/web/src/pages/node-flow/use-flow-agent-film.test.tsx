import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import {
  createNodeFlowDocument,
  type FlowApproval,
  type FlowRunView,
  flowProposalKey,
  getFlowAgentFilmRevision,
  type NodeFlowDocument,
  type RequestFilmAudioAction,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { FlowGenerationMode } from "@/lib/flow-agent-run";
import { createNodeFlowNode } from "@/lib/node-flow";
import { createNodeFlowHistory } from "@/lib/node-flow-history";
import type { NodeFlowVoiceoverAsset } from "@/lib/node-flow-tts";
import type { FlowAgentRunController } from "./use-flow-agent-run";

const dom = installDomTestGlobals();
const { act, cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/en/node-flow");
await i18n.init({ lng: "en", defaultNS: "nodeFlow", resources: { en: { nodeFlow } } });
const { useFlowAgentFilm } = await import("./use-flow-agent-film");
const { flowTopUp } = await import("@/lib/flow-agent-top-up");
const { useRechargeStore } = await import("@/stores/use-recharge-store");
const { ApiError } = await import("@/lib/api");
afterEach(() => {
  cleanup();
  useRechargeStore.getState().close();
  window.sessionStorage.clear();
  window.localStorage.clear();
});
after(() => dom.restore());

const projectId = "11111111-1111-4111-8111-111111111111";
const runId = "22222222-2222-4222-8222-222222222222";
const LINE = 1_200;
const MUSIC = 75_000;
const film = (): NodeFlowDocument => ({
  ...createNodeFlowDocument(),
  nodes: ["a", "b", "c"].map((id, index) =>
    createNodeFlowNode(
      "video",
      { x: index * 600, y: 0 },
      { id, title: id, media: { id: `${id}-m`, url: `https://cdn.test/${id}.mp4`, duration: 5 } },
    ),
  ),
});
const request = (extra: Partial<RequestFilmAudioAction> = {}): RequestFilmAudioAction => ({
  _type: "request_film_audio",
  runId,
  projectId,
  toolCallId: "call",
  expectedRevision: getFlowAgentFilmRevision(film()),
  voice: { model: "minimax-speech-2.8", voiceId: "Calm_Woman", speed: 1 },
  lines: [
    { nodeId: "a", text: "One" },
    { nodeId: "b", text: "Two" },
  ],
  music: { description: "Piano", durationSeconds: 15, instrumental: true },
  ...extra,
});

function setup({
  server = false,
  balance = 1_000_000,
  mode = "manual" as FlowGenerationMode,
  approve = async (_command: FlowApproval) => true,
  generate = async (_text: string, _key: string) => {},
  refresh = async () => {},
  proposal,
  start = film(),
}: {
  server?: boolean;
  balance?: number;
  mode?: FlowGenerationMode;
  approve?: (command: FlowApproval) => Promise<boolean>;
  generate?: (text: string, key: string) => Promise<void>;
  refresh?: () => Promise<void>;
  proposal?: RequestFilmAudioAction;
  start?: NodeFlowDocument;
} = {}) {
  let document = start;
  let runs: FlowRunView[] = [];
  let occupied = false;
  const lock = { current: false };
  const history = createNodeFlowHistory();
  const sent: FlowApproval[] = [];
  const paid: Array<{ text: string; key: string }> = [];
  const reports: Array<{ results: string[]; continued: boolean }> = [];
  const topUp = flowTopUp("owner", projectId);
  const commit = (update: (value: NodeFlowDocument) => NodeFlowDocument, group?: string) => {
    const next = update(document);
    if (next === document) return false;
    history.record(document, next, group);
    document = next;
    return true;
  };
  const hook = renderHook(
    () => {
      const list = { enabled: server, revision: 0, runs, proposal };
      return useFlowAgentFilm({
        lock,
        availableMicroUsd: balance,
        billingEnabled: true,
        flow: {
          document,
          readDocument: () => document,
          save: async () => {
            document = { ...document, revision: document.revision + 1 };
            return true;
          },
          conflict: false,
        },
        editor: {
          commit,
          undo: () => {
            document = history.undo(document);
          },
          undoGroup: history.currentGroup(),
          setAudioPending: history.setAudioPending,
          updateNode: (id, update, generated) =>
            commit(
              (value) => ({
                ...value,
                nodes: value.nodes.map((node) => (node.id === id ? { ...node, ...update } : node)),
              }),
              generated ? `audio-result:${id}` : undefined,
            ),
        },
        feed: {
          list,
          ownerId: "owner",
          projectId,
          refresh,
          stop: async () => {},
          approve: async (command: FlowApproval) => {
            sent.push(structuredClone(command));
            return approve(command);
          },
        } as never,
        run: {
          mode,
          topUp,
          filmRuns: runs,
          dialogOpen: useRechargeStore((state) => state.isOpen),
          occupied: () => occupied,
          refreshBalance: () => {},
          publish: (report: { nodes: { result: string }[] }, continued: boolean) =>
            reports.push({ results: report.nodes.map(({ result }) => result), continued }),
        } as unknown as FlowAgentRunController,
        services: {
          purchase: async () => false,
          seconds: async () => undefined,
          generate: async (input, key, _owner, signal): Promise<NodeFlowVoiceoverAsset> => {
            paid.push({ text: input.text, key });
            await Promise.race([
              generate(input.text, key),
              new Promise((_resolve, reject) =>
                signal?.addEventListener("abort", () => reject(signal.reason)),
              ),
            ]);
            return {
              assetId: `asset-${input.text}`,
              url: `https://cdn.test/${encodeURIComponent(input.text)}.mp3`,
              title: "tts",
              mimeType: "audio/mpeg",
              durationSeconds: 2,
            };
          },
        },
      });
    },
    { wrapper: ({ children }) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider> },
  );
  return {
    ...hook,
    sent,
    paid,
    reports,
    lock,
    history,
    commit,
    topUp,
    read: () => document,
    audio: () => document.nodes.filter(({ type }) => type === "audio"),
    set: (next: { balance?: number; runs?: FlowRunView[]; occupied?: boolean }) => {
      balance = next.balance ?? balance;
      runs = next.runs ?? runs;
      occupied = next.occupied ?? occupied;
      hook.rerender();
    },
  };
}
const receipt = (outcome: ReturnType<ReturnType<typeof useFlowAgentFilm>["submit"]>) => {
  assert.ok("receipt" in outcome, "error" in outcome ? outcome.error : "");
  return outcome.receipt;
};

test("nothing is written or paid until the user approves the edited lines", async () => {
  const { result, paid, read, audio, reports } = setup();
  const before = read();
  act(() => {
    const ack = receipt(result.current.submit(request()));
    assert.equal(ack.state, "awaiting_approval");
    assert.equal(ack.totalMicroUsd, 2 * LINE + MUSIC);
  });
  assert.equal(read(), before);
  const { values } = result.current.proposal!;
  act(() => result.current.edit({ ...values, lines: [{ nodeId: "a", text: "Changed" }] }));
  assert.equal(result.current.total, LINE + MUSIC);
  await act(async () => {
    await Promise.all([result.current.approve(), result.current.approve()]);
  });
  assert.deepEqual(paid.map(({ text }) => text).sort(), ["Changed", "Piano"]);
  assert.ok(audio().every(({ media }) => media));
  assert.deepEqual(reports, [{ results: ["succeeded", "succeeded"], continued: false }]);
  const [record] = result.current.records;
  assert.deepEqual([record.summary.lines, record.cost], [1, LINE + MUSIC]);
  assert.equal(result.current.proposal, null);
});

test("one undo takes the paid audio out of the film", async () => {
  const { result, read, audio, rerender } = setup();
  act(() => void result.current.submit(request()));
  await act(async () => result.current.approve());
  rerender();
  const [record] = result.current.records;
  assert.equal(result.current.canUndo(record), true);
  act(() => result.current.undo(record));
  assert.equal(audio().length, 0);
  assert.equal(read().timeline, undefined);
  assert.equal(result.current.records[0].undone, true);
});

test("automatic mode starts when affordable; a short balance waits and resumes once", async () => {
  const rich = setup({ mode: "automatic" });
  act(() => assert.equal(receipt(rich.result.current.submit(request())).state, "started"));
  await waitFor(() => assert.equal(rich.result.current.records.length, 1));
  assert.equal(rich.paid.length, 3);

  const poor = setup({ mode: "automatic", balance: 1_000 });
  act(() =>
    assert.equal(receipt(poor.result.current.submit(request())).state, "awaiting_approval"),
  );
  await act(async () => poor.result.current.approve());
  assert.equal(poor.paid.length, 0);
  act(() => poor.result.current.recharge());
  assert.equal(useRechargeStore.getState().isOpen, true);
  act(() => poor.set({ balance: 1_000_000 }));
  assert.equal(poor.paid.length, 0);
  act(() => useRechargeStore.getState().close());
  await waitFor(() => assert.equal(poor.result.current.records.length, 1));
  assert.equal(poor.paid.length, 3);
});

test("a lost server response is sent again unchanged and never submits twice", async () => {
  let calls = 0;
  const { result, sent, audio, lock, paid } = setup({
    server: true,
    approve: async () => {
      calls += 1;
      if (calls === 1) throw new Error("offline");
      return true;
    },
  });
  const action = request({ followUp: "Next" });
  act(() => void result.current.submit(action));
  await act(async () => result.current.approve());
  assert.equal(result.current.problem, "unconfirmed");
  assert.equal(result.current.held, true);
  assert.equal(lock.current, true);
  assert.equal(audio().length, 3);
  assert.ok("error" in result.current.submit(request({ toolCallId: "race" })));
  await act(async () => {
    await Promise.all([result.current.approve(), result.current.approve()]);
  });
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0], sent[1]);
  const [command] = sent;
  assert.deepEqual(command.proposal, action);
  assert.equal(command.groupId, flowProposalKey(action));
  assert.deepEqual(
    command.nodeIds,
    audio().map(({ id }) => id),
  );
  assert.deepEqual(Object.values(command.baselines!), [null, null, null]);
  assert.equal(command.total, 2 * LINE + MUSIC);
  assert.equal(command.caps.length, 3);
  assert.equal(result.current.held, false);
  assert.equal(lock.current, false);
  assert.equal(result.current.startedHere(command.groupId), true);
  assert.deepEqual(paid, []);
});

test("a definite rejection rolls the canvas back and keeps the card", async () => {
  const { result, audio, read } = setup({
    server: true,
    approve: async () => {
      throw new ApiError("no", "INSUFFICIENT_BALANCE", undefined, 402);
    },
  });
  act(() => void result.current.submit(request()));
  await act(async () => result.current.approve());
  assert.equal(audio().length, 0);
  assert.equal(read().timeline, undefined);
  assert.equal(result.current.problem, "balance");
  assert.ok(result.current.proposal);
  assert.equal(result.current.held, false);
});

test("a failed line keeps the film, and its retry reuses the paid request", async () => {
  let failures = 1;
  const { result, paid, audio, reports } = setup({
    generate: async (text) => {
      if (text === "Two" && failures-- > 0) throw new Error("connection lost");
    },
  });
  act(() => void result.current.submit(request()));
  await act(async () => result.current.approve());
  const [record] = result.current.records;
  const failed = result.current.failedItems(record);
  assert.deepEqual(
    failed.map(({ title, text, microUsd, uncharged }) => [title, text, microUsd, uncharged]),
    [["b", "Two", LINE, false]],
  );
  assert.equal(record.cost, LINE + MUSIC);
  await act(async () => result.current.retry(record.id));
  const keys = paid.filter(({ text }) => text === "Two").map(({ key }) => key);
  assert.equal(keys.length, 2);
  assert.equal(keys[0], keys[1]);
  assert.equal(paid.length, 4);
  assert.ok(audio().every(({ media }) => media));
  assert.equal(result.current.records[0].cost, 2 * LINE + MUSIC);
  assert.equal(result.current.failedItems(result.current.records[0]).length, 0);
  assert.equal(reports.length, 1);
});

test("a spent request key is replaced so the retry can succeed", async () => {
  let failures = 1;
  const { result, paid } = setup({
    generate: async (text) => {
      if (text === "One" && failures-- > 0)
        throw new ApiError("gone", "TTS_ATTEMPTS_EXHAUSTED", undefined, 429);
    },
  });
  act(() => void result.current.submit(request({ music: undefined })));
  await act(async () => result.current.approve());
  await act(async () => result.current.retry(result.current.records[0].id));
  const keys = paid.filter(({ text }) => text === "One").map(({ key }) => key);
  assert.equal(new Set(keys).size, 2);
});

test("a pending proposal comes back after a reload and only starts on a click", async () => {
  const { result, sent } = setup({ server: true, mode: "automatic", proposal: request() });
  assert.equal(result.current.proposal?.values.lines.length, 2);
  assert.equal(sent.length, 0);
  act(() => result.current.dismiss());
  assert.equal(result.current.proposal, null);
  const other = setup({ server: true, proposal: request() });
  await act(async () => other.result.current.approve());
  assert.equal(other.sent.length, 1);
});

test("a stale film or a node run in progress refuses the request", () => {
  const { result, set } = setup();
  assert.ok("error" in result.current.submit(request({ expectedRevision: "old" })));
  set({ occupied: true });
  assert.ok("error" in result.current.submit(request()));
  assert.equal(result.current.proposal, null);
});

test("Stop keeps what is finished, says so, and does not call the Agent", async () => {
  const { result, reports, audio, lock } = setup({
    generate: (text) => (text === "Piano" ? new Promise(() => {}) : Promise.resolve()),
  });
  act(() => void result.current.submit(request({ followUp: "Next" })));
  let run: Promise<void> | undefined;
  act(() => {
    run = result.current.approve();
  });
  await waitFor(() =>
    assert.equal(result.current.job?.items.filter(({ state }) => state === "done").length, 2),
  );
  assert.equal(lock.current, true);
  assert.equal(result.current.generatingIds.length, 1);
  await act(async () => {
    await result.current.stop();
    await run;
  });
  assert.equal(result.current.job, null);
  assert.equal(lock.current, false);
  assert.deepEqual(reports, [
    { results: ["succeeded", "succeeded", "not_started"], continued: false },
  ]);
  assert.equal(audio().filter(({ media }) => media).length, 2);
});

test("the editor starts one line at once with the film's voice and leaves no extra card", async () => {
  const { result, paid, audio, reports, sent } = setup({ server: true });
  let outcome: string | undefined;
  await act(async () => {
    outcome = await result.current.requestVoice("b", "Fresh line");
  });
  assert.equal(outcome, "started");
  assert.deepEqual(
    paid.map(({ text }) => text),
    ["Fresh line"],
  );
  assert.equal(sent.length, 0);
  assert.equal(audio().length, 1);
  assert.equal(result.current.proposal, null);
  assert.deepEqual(reports, []);
  assert.equal(result.current.records[0].quiet, true);
});

test("the editor shows the top-up card when the balance is short and starts after a top-up", async () => {
  const { result, paid, set } = setup({ server: true, balance: 10 });
  let outcome: string | undefined;
  await act(async () => {
    outcome = await result.current.requestVoice("b", "Fresh line");
  });
  assert.equal(outcome, "panel");
  assert.equal(result.current.proposal?.values.lines[0].text, "Fresh line");
  act(() => result.current.recharge());
  act(() => useRechargeStore.getState().close());
  act(() => set({ balance: 1_000_000 }));
  await waitFor(() => assert.equal(paid.length, 1));
});

test("a failed line is marked until any later take of it works", async () => {
  let failures = 1;
  const { result, audio } = setup({
    generate: async (text) => {
      if (text === "Two" && failures-- > 0) throw new Error("connection lost");
    },
  });
  act(() => void result.current.submit(request()));
  await act(async () => result.current.approve());
  const broken = audio().find(({ media }) => !media)!;
  assert.deepEqual([...result.current.failedVoiceIds], [broken.id]);
  await act(async () => {
    await result.current.requestVoice("b", "Two again");
  });
  assert.equal(result.current.failedVoiceIds.size, 0);
  assert.equal(result.current.failedItems(result.current.records[0]).length, 0);
  assert.equal(result.current.records[0].summary.lines, 2);
});

test("a finished server run becomes one result with the charged total", async () => {
  const { result, sent, audio, set } = setup({ server: true });
  act(() => void result.current.submit(request()));
  await act(async () => result.current.approve());
  const view = (status: FlowRunView["status"], charged: number | null): FlowRunView => ({
    id: "run",
    agent: { titles: {}, continued: false },
    sequence: 1,
    approvalId: sent[0].approvalId,
    groupId: sent[0].groupId,
    status,
    reason: null,
    total: sent[0].total,
    version: 1,
    projectedRevision: null,
    steps: audio().map(({ id }, index) => ({
      nodeId: id,
      phase: status === "active" ? "waiting" : index === 1 ? "failed" : "succeeded",
      attached: true,
      receipt: null,
      errorCode: null,
      charged: index === 1 ? 0 : charged,
      reserved: 0,
    })),
  });
  act(() => set({ runs: [view("active", null)] }));
  assert.equal(result.current.activeRun?.id, "run");
  assert.equal(result.current.busy, true);
  act(() => set({ runs: [view("partial", 500)] }));
  assert.equal(result.current.busy, false);
  const [record] = result.current.records;
  assert.deepEqual([record.id, record.quiet, record.cost], ["run", false, 1_000]);
  assert.deepEqual(
    result.current.failedItems(record).map(({ title, uncharged }) => [title, uncharged]),
    [["b", true]],
  );
});

test("a confirmed start never brings the approval back when the status check fails", async () => {
  const { result, sent, audio } = setup({
    server: true,
    refresh: async () => {
      throw new Error("offline");
    },
  });
  act(() => void result.current.submit(request()));
  await act(async () => result.current.approve());
  assert.equal(sent.length, 1);
  assert.equal(result.current.proposal, null);
  assert.equal(result.current.problem, null);
  assert.equal(audio().length, 3);
});

test("page narration preserves an in-flight user trim while fitting the other new voice", async () => {
  const start = film();
  start.timeline = {
    transition: "cut",
    shots: [
      { nodeId: "a", trimEnd: 1 },
      { nodeId: "b", trimEnd: 1 },
    ],
  };
  const page = setup({
    start,
    generate: async (text) => {
      if (text === "One")
        page.commit((doc) => ({
          ...doc,
          timeline: {
            ...doc.timeline!,
            shots: doc.timeline!.shots.map((shot) =>
              shot.nodeId === "a" ? { ...shot, trimEnd: 0.5 } : shot,
            ),
          },
        }));
    },
  });
  act(
    () =>
      void receipt(
        page.result.current.submit(
          request({ expectedRevision: getFlowAgentFilmRevision(start), music: undefined }),
        ),
      ),
  );
  await act(async () => page.result.current.approve());
  assert.deepEqual(
    page.read().timeline?.shots.map((s) => s.trimEnd),
    [0.5, 2.35],
  );
});
