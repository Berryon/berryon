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
  assets = new Map<string, string>(),
  generate = async (_text: string, _key: string) => {},
  refresh = async () => {},
  save = async () => true,
  purchase = async () => false,
  proposal,
  start = film(),
}: {
  server?: boolean;
  balance?: number;
  mode?: FlowGenerationMode;
  approve?: (command: FlowApproval) => Promise<boolean>;
  assets?: Map<string, string>;
  generate?: (text: string, key: string) => Promise<void>;
  refresh?: () => Promise<void>;
  save?: () => Promise<boolean>;
  purchase?: () => Promise<boolean>;
  proposal?: RequestFilmAudioAction;
  start?: NodeFlowDocument;
} = {}) {
  let document = start;
  let runs: FlowRunView[] = [];
  let occupied = false;
  let dirty = false;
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
            const saved = await save();
            dirty = !saved;
            if (saved) document = { ...document, revision: document.revision + 1 };
            return saved;
          },
          conflict: false,
          dirty,
          saving: false,
        },
        editor: {
          commit,
          undo: () => {
            document = history.undo(document);
          },
          undoSteps: history.undoSteps,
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
          purchase,
          seconds: async () => undefined,
          generate: async (input, key, _owner, signal): Promise<NodeFlowVoiceoverAsset> => {
            paid.push({ text: input.text, key });
            await Promise.race([
              generate(input.text, key),
              new Promise((_resolve, reject) =>
                signal?.addEventListener("abort", () => reject(signal.reason)),
              ),
            ]);
            const assetId = assets.get(key) ?? `asset-${assets.size}`;
            assets.set(key, assetId);
            return {
              assetId,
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
    topUp,
    read: () => document,
    commit,
    undo: () => {
      document = history.undo(document);
      hook.rerender();
    },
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

const spoken = (document: NodeFlowDocument) =>
  document.nodes.filter(({ type }) => type === "audio");

test("a retry after a lost response, a reload or another tab asks for the same take", async () => {
  const assets = new Map<string, string>();
  const keys: string[] = [];
  let lost = true;
  let document = film();
  for (let tab = 0; tab < 3; tab += 1) {
    const page = setup({
      start: document,
      assets,
      generate: async (_text, key) => {
        keys.push(key);
        assets.set(key, assets.get(key) ?? `asset-${assets.size}`);
        if (lost) throw new Error("connection lost");
      },
    });
    await act(async () => {
      await page.result.current.requestVoice("b", "Hello");
    });
    document = page.read();
    page.unmount();
    lost = tab === 0;
  }
  assert.equal(new Set(keys).size, 1);
  assert.equal(assets.size, 1);
  lost = false;
  const later = setup({ start: document, assets });
  await act(async () => {
    await later.result.current.requestVoice("b", "Hello");
  });
  assert.equal(assets.size, 2);
  assert.equal(spoken(later.read()).length, 1);
});

test("an exhausted key moves on by itself, in every tab to the same next key", async () => {
  const placed = setup({
    generate: async () => {
      throw new Error("connection lost");
    },
  });
  await act(async () => {
    await placed.result.current.requestVoice("b", "Hello");
  });
  const start = placed.read();
  const [spent] = placed.paid.map(({ key }) => key);
  const used: string[][] = [];
  for (let tab = 0; tab < 2; tab += 1) {
    const page = setup({
      start,
      generate: async (_text, key) => {
        if (key === spent) throw new ApiError("spent", "TTS_ATTEMPTS_EXHAUSTED", undefined, 429);
      },
    });
    await act(async () => {
      await page.result.current.requestVoice("b", "Hello");
    });
    used.push(page.paid.map(({ key }) => key));
    assert.ok(page.audio()[0].media);
    page.unmount();
  }
  assert.equal(used[0].length, 2);
  assert.deepEqual(used[0], used[1]);
});

for (const server of [false, true])
  test(`undo at any moment never sends text that was not approved (server=${server})`, async () => {
    const old = setup();
    act(() => void old.result.current.submit(request({ music: undefined })));
    await act(async () => old.result.current.approve());
    const start = { ...old.read(), revision: 0 };
    cleanup();
    for (const moment of ["purchase", "save", "send", "last-save"]) {
      let page: ReturnType<typeof setup> | undefined;
      let saves = 0;
      const at = (now: string) => {
        if (now !== moment || !page) return;
        page.undo();
        page.undo();
      };
      const action = request({
        music: undefined,
        toolCallId: moment,
        expectedRevision: getFlowAgentFilmRevision(start),
        lines: [{ nodeId: "a", text: "A brand new line" }],
      });
      page = setup({
        server,
        start,
        purchase: async () => {
          at("purchase");
          return false;
        },
        save: async () => {
          saves += 1;
          at(saves === 1 ? "save" : "last-save");
          return true;
        },
        approve: async () => {
          at("send");
          return true;
        },
        generate: async () => at("send"),
      });
      const { result, paid, sent, read } = page;
      page.commit((value) => ({ ...value, viewport: { x: 1, y: 1, zoom: 1 } }));
      act(() => void result.current.submit(action));
      await act(async () => result.current.approve());
      assert.ok(paid.every(({ text }) => text === "A brand new line"));
      const [voice] = spoken(read());
      if (server) assert.equal(sent.length, 1);
      else assert.equal(paid.length, 1);
      assert.equal(voice.draft.prompt, "A brand new line", moment);
      if (!server) assert.equal(voice.media?.id, "asset-0");
      cleanup();
    }
  });

test("an edit during the first save shows the card again and pays nothing", async () => {
  for (const server of [false, true]) {
    let page: ReturnType<typeof setup> | undefined;
    page = setup({
      server,
      save: async () => {
        page?.commit((value) => ({
          ...value,
          nodes: value.nodes.map((node) =>
            node.type === "audio"
              ? { ...node, draft: { ...node.draft, prompt: "Somebody else" } }
              : node,
          ),
        }));
        return true;
      },
    });
    const { result, paid, sent } = page;
    act(() => void result.current.submit(request()));
    await act(async () => result.current.approve());
    assert.deepEqual([paid.length, sent.length], [0, 0]);
    assert.equal(result.current.problem, "changed");
    assert.equal(result.current.proposal?.values.lines[0].text, "One");
    assert.equal(page.audio().length, 0);
    cleanup();
  }
});

test("a retry never sends other text or another price than the failure card shows", async () => {
  let failures = 1;
  const page = setup({
    generate: async (text) => {
      if (text === "Two" && failures-- > 0) throw new Error("connection lost");
    },
  });
  const { result, paid } = page;
  act(() => void result.current.submit(request({ music: undefined })));
  await act(async () => result.current.approve());
  const [record] = result.current.records;
  const [failed] = result.current.failedItems(record);
  act(() => {
    page.commit((value) => ({
      ...value,
      nodes: value.nodes.map((node) =>
        node.id === failed.nodeId
          ? { ...node, draft: { ...node.draft, prompt: "Something longer than before" } }
          : node,
      ),
    }));
    page.rerender();
  });
  const before = paid.length;
  await act(async () => result.current.retry(record.id));
  assert.equal(paid.length, before);
  assert.deepEqual(result.current.proposal?.values.lines, [{ nodeId: "b", text: "Two" }]);
  assert.equal(result.current.total, LINE);
  await act(async () => result.current.approve());
  assert.equal(paid.at(-1)?.text, "Two");
  assert.equal(result.current.failedItems(result.current.records[0]).length, 0);
});

test("audio whose node disappeared is kept and can be put in the film for free", async () => {
  let page: ReturnType<typeof setup> | undefined;
  page = setup({
    generate: async (text) => {
      if (text === "Two")
        page?.commit((value) => ({
          ...value,
          nodes: value.nodes.filter(({ draft }) => draft.prompt !== "Two"),
          timeline: {
            ...value.timeline!,
            shots: value.timeline!.shots.map(({ voiceoverNodeId, ...shot }) =>
              shot.nodeId === "b" || !voiceoverNodeId ? shot : { ...shot, voiceoverNodeId },
            ),
          },
        }));
    },
  });
  const { result, paid, reports } = page;
  act(() => void result.current.submit(request({ music: undefined })));
  await act(async () => result.current.approve());
  const [record] = result.current.records;
  assert.deepEqual(
    record.items.map(({ state }) => state),
    ["done", "detached"],
  );
  assert.equal(record.cost, 2 * LINE);
  assert.deepEqual(reports[0].results, ["succeeded", "failed"]);
  const before = paid.length;
  await act(async () => result.current.putInFilm(record.id));
  assert.equal(paid.length, before);
  assert.ok(result.current.records[0].items.every(({ state }) => state === "done"));
  const shot = page.read().timeline?.shots.find(({ nodeId }) => nodeId === "b");
  const voice = page.read().nodes.find(({ id }) => id === shot?.voiceoverNodeId);
  assert.equal(voice?.media?.id, record.items[1].asset?.id);
});

test("a failed last save is shown and saving again generates nothing", async () => {
  let saves = 0;
  const { result, paid } = setup({
    save: async () => {
      saves += 1;
      return saves !== 2;
    },
  });
  act(() => void result.current.submit(request()));
  await act(async () => result.current.approve());
  assert.equal(result.current.records[0].unsaved, true);
  assert.ok(window.localStorage.length > 0);
  const clips = () =>
    Array.from({ length: window.localStorage.length }, (_, index) =>
      window.localStorage.key(index),
    ).filter((key) => key?.startsWith("node-flow-audio:"));
  assert.equal(clips().length, 1);
  await act(async () => result.current.saveAgain());
  assert.equal(result.current.records[0].unsaved, false);
  assert.equal(clips().length, 0);
  assert.equal(paid.length, 3);
});

test("undoing the result never touches an edit the user made in between", async () => {
  let page: ReturnType<typeof setup> | undefined;
  const move = () =>
    page?.commit((value) => ({
      ...value,
      nodes: value.nodes.map((node) =>
        node.id === "c" ? { ...node, position: { x: 9, y: 9 } } : node,
      ),
    }));
  page = setup({ start: { ...film() }, generate: async () => void move() });
  const { result, read, history } = page;
  act(() => void result.current.submit(request({ music: undefined })));
  await act(async () => result.current.approve());
  page.rerender();
  assert.equal(result.current.canUndo(result.current.records[0]), false);
  act(() => result.current.undo(result.current.records[0]));
  assert.equal(read().nodes.find(({ id }) => id === "c")?.position.x, 9);
  while (history.undoSteps()[0] === undefined) act(() => page?.undo());
  assert.equal(result.current.canUndo(result.current.records[0]), true);
  act(() => result.current.undo(result.current.records[0]));
  assert.equal(spoken(read()).length, 0);
});

test("a lost approval can be settled although the film can no longer be priced", async () => {
  let calls = 0;
  const page = setup({
    server: true,
    approve: async () => {
      calls += 1;
      if (calls === 1) throw new Error("offline");
      if (calls === 2) throw new ApiError("slow down", "RATE_LIMITED", undefined, 429);
      throw new ApiError("changed", "FLOW_CHANGED", undefined, 409);
    },
  });
  const { result, sent, lock } = page;
  act(() => void result.current.submit(request()));
  await act(async () => result.current.approve());
  act(() => {
    page.commit((value) => ({
      ...value,
      nodes: value.nodes.filter(({ id }) => id !== "a" && id !== "b"),
      timeline: { ...value.timeline!, shots: [{ nodeId: "c" }] },
    }));
    page.rerender();
  });
  assert.equal(result.current.total, null);
  await act(async () => result.current.approve());
  assert.equal(result.current.held, true);
  assert.equal(result.current.problem, "unconfirmed");
  await act(async () => result.current.approve());
  assert.equal(result.current.held, false);
  assert.equal(lock.current, false);
  assert.deepEqual(sent[0], sent[2]);
});

test("an automatic start that does not happen falls back to the card with a reason", async () => {
  const { result, paid } = setup({ mode: "automatic", purchase: async () => true });
  act(() => void result.current.submit(request()));
  await waitFor(() => assert.equal(result.current.problem, "paused"));
  assert.ok(result.current.proposal);
  assert.equal(paid.length, 0);
});

test("server audio that was not attached is offered for the film instead of a success", async () => {
  const page = setup({ server: true });
  const { result, sent, audio, set } = page;
  act(() => void result.current.submit(request({ music: undefined })));
  await act(async () => result.current.approve());
  const steps = audio().map(({ id }, index) => ({
    nodeId: id,
    phase: "succeeded",
    attached: index === 0,
    receipt: {
      kind: "audio",
      nodeId: id,
      media: { id: `made-${index}`, url: `https://cdn.test/${index}.mp3`, duration: 2 },
    },
    errorCode: null,
    charged: LINE,
    reserved: 0,
  }));
  page.commit((value) => ({
    ...value,
    nodes: value.nodes.map((node) =>
      node.id === steps[0].nodeId ? { ...node, media: steps[0].receipt.media } : node,
    ),
  }));
  act(() =>
    set({
      runs: [
        {
          id: "run",
          agent: { titles: {}, continued: false },
          sequence: 1,
          approvalId: sent[0].approvalId,
          groupId: sent[0].groupId,
          status: "completed",
          reason: null,
          total: 2 * LINE,
          version: 1,
          projectedRevision: null,
          steps,
        } as unknown as FlowRunView,
      ],
    }),
  );
  assert.deepEqual(
    result.current.records[0].items.map(({ state }) => state),
    ["done", "detached"],
  );
  await act(async () => result.current.putInFilm("run"));
  assert.ok(audio().some(({ media }) => media?.id === "made-1"));
});

test("after a reload a failed new take stays failed until a later take replaces the sound", async () => {
  const run = (nodeId: string): FlowRunView => ({
    id: "run",
    agent: { titles: {}, continued: false },
    sequence: 1,
    approvalId: "approval",
    groupId: "flow-agent:old:call",
    status: "failed",
    reason: null,
    total: LINE,
    version: 1,
    projectedRevision: null,
    steps: [
      {
        nodeId,
        phase: "failed",
        attached: false,
        receipt: null,
        errorCode: "TTS_FAILED",
        charged: 0,
        reserved: 0,
      },
    ],
  });
  const first = setup();
  act(
    () =>
      void first.result.current.submit(request({ music: undefined, lines: [request().lines[0]] })),
  );
  await act(async () => first.result.current.approve());
  const recorded = { ...first.read(), revision: 0 };
  const [{ id }] = first.audio();
  first.unmount();
  const states: string[] = [];
  for (const failing of [true, false]) {
    const second = setup({
      start: recorded,
      assets: new Map([
        ["x", "x"],
        ["y", "y"],
      ]),
      generate: async () => {
        if (failing) throw new Error("connection lost");
      },
    });
    await act(async () => {
      await second.result.current.requestVoice("a", "Another line");
    });
    const saved = second.read();
    second.unmount();
    const reloaded = setup({ start: { ...saved, revision: 0 } });
    act(() => reloaded.set({ runs: [run(id)] }));
    states.push(reloaded.result.current.records[0].items[0].state);
    reloaded.unmount();
  }
  assert.deepEqual(states, ["failed", "done"]);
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
