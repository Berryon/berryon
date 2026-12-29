import {
  canonicalFlowValue,
  type FlowAgentRunReceipt,
  type FlowAgentRunReport,
  type FlowApproval,
  type FlowRunView,
  fitFilmToVoices,
  flowPlanDigest,
  flowProposalKey,
  flowRegenerationBaselines,
  flowRunActive,
  flowRunCaps,
  getFlowAgentFilmRevision,
  type NodeFlowDocument,
  planNodeFlowGroupExecution,
  type RequestFilmAudioAction,
  resolveNodeFlowAudioRequest,
} from "@repo/shared";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { filmShotVoice } from "@/components/node-flow/film-editor-voices";
import { ApiError } from "@/lib/api";
import { getDesktopAiNeed, showApiKeyToast } from "@/lib/api-keys";
import { isDesktopCloud } from "@/lib/desktop-account";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { quoteFilmAudio } from "@/lib/flow-agent-film";
import {
  applyFilmValues,
  type FilmAudioItem,
  type FilmValues,
  filmAudioItems,
  filmAudioRequestKey,
  filmValues,
  readFilmAudioSeconds,
  revertFilmAudio,
  runFilmAudio,
  sumFilmAudio,
} from "@/lib/flow-agent-film-audio";
import { type FilmSummary, summarizeFilm } from "@/lib/flow-agent-film-summary";
import { canAutoGenerate } from "@/lib/flow-agent-run";
import { flowAgentUndoGroup } from "@/lib/node-flow-agent-graph";
import { FILM_AUDIO_STEP } from "@/lib/node-flow-history";
import {
  AudioClipPending,
  audioClipStorage,
  generateNodeFlowVoiceover,
  nodeFlowTtsAttemptSignature,
} from "@/lib/node-flow-tts";
import { promptNodeFlowTtsKey, shouldResetNodeFlowTtsAttempt } from "@/lib/node-flow-tts-error";
import { usePricingTariffVersion } from "@/lib/pricing-tariffs-client";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import type { FlowAgentRunController } from "./use-flow-agent-run";
import type { useFlowRunFeed } from "./use-flow-server-runs";
import type { useNodeFlow } from "./use-node-flow";
import type { NodeFlowEditor } from "./use-node-flow-editor";

export interface FilmProposal {
  id: string;
  action: RequestFilmAudioAction;
  values: FilmValues;
  server: boolean;
}

export type FilmProblem = "changed" | "balance" | "unconfirmed" | "failed" | "blocked" | "missing";

export interface FilmJob {
  id: string;
  items: FilmAudioItem[];
  total: number | null;
  cutting: boolean;
  stopping: boolean;
}

export interface FilmRecord {
  id: string;
  key: string;
  items: FilmAudioItem[];
  summary: FilmSummary;
  cost: number | null;
  report: FlowAgentRunReport;
  quiet: boolean;
  undone: boolean;
  accepted?: boolean;
  editor?: boolean;
}

interface Hold {
  id: string;
  command: FlowApproval;
  before: NodeFlowDocument;
  nodeIds: string[];
}

type Editor = Pick<
  NodeFlowEditor,
  "commit" | "undo" | "undoGroup" | "updateNode" | "setAudioPending"
>;

const EDITOR_CALL = "film-editor";
const fromEditor = (action: RequestFilmAudioAction) => action.toolCallId === EDITOR_CALL;

const defaults = {
  generate: generateNodeFlowVoiceover,
  purchase: (userId: string) => promptFirstPurchase(userId),
  seconds: readFilmAudioSeconds,
};

function reportOf(items: readonly FilmAudioItem[], followUp?: string): FlowAgentRunReport {
  return {
    type: "flow_run",
    ...(followUp && { followUp }),
    nodes: items.map(({ nodeId, title, state, code }) => ({
      nodeId,
      title: title.slice(0, 255),
      result: state === "done" ? "succeeded" : state === "failed" ? "failed" : "not_started",
      ...(code && state === "failed" && { error: code }),
    })),
  };
}

const DONE = new Set(["succeeded", "partial", "skipped"]);

export function filmRunItems(
  run: FlowRunView,
  document: NodeFlowDocument,
  billingEnabled: boolean,
): FilmAudioItem[] {
  const known = new Map(
    filmAudioItems(
      document,
      run.steps.map(({ nodeId }) => nodeId),
      billingEnabled,
    ).map((item) => [item.nodeId, item]),
  );
  return run.steps.map(({ nodeId, phase, charged, errorCode }) => {
    const item: FilmAudioItem = known.get(nodeId) ?? {
      nodeId,
      clipId: null,
      kind: "voice",
      title: run.agent?.titles[nodeId] ?? "",
      text: "",
      microUsd: null,
      state: "queued",
    };
    let state: FilmAudioItem["state"] = "stopped";
    if (DONE.has(phase)) state = "done";
    else if (phase === "failed") state = "failed";
    else if (phase === "prepared" || phase === "admitted") state = "active";
    else if (phase === "waiting" && flowRunActive(run)) state = "queued";
    return {
      ...item,
      state,
      microUsd: charged ?? item.microUsd,
      ...(errorCode && { code: errorCode }),
      ...(state === "failed" && { uncharged: !charged }),
    };
  });
}

export function useFlowAgentFilm({
  flow,
  editor,
  feed,
  run,
  lock,
  availableMicroUsd,
  billingEnabled,
  services = defaults,
}: {
  flow: Pick<ReturnType<typeof useNodeFlow>, "document" | "readDocument" | "save" | "conflict">;
  editor: Editor;
  feed: ReturnType<typeof useFlowRunFeed>;
  run: FlowAgentRunController;
  lock: RefObject<boolean>;
  availableMicroUsd?: number;
  billingEnabled: boolean;
  services?: typeof defaults;
}) {
  const { t } = useTranslation("nodeFlow");
  usePricingTariffVersion();
  const [proposal, setProposal] = useState<FilmProposal | null>(null);
  const [problem, setProblem] = useState<FilmProblem | null>(null);
  const [starting, setStarting] = useState(false);
  const [job, setJob] = useState<FilmJob | null>(null);
  const [records, setRecords] = useState<FilmRecord[]>([]);
  const [resumeRetry, setResumeRetry] = useState<string | null>(null);
  const hold = useRef<Hold | null>(null);
  const seen = useRef(new Set<string>());
  const startedHere = useRef(new Set<string>());
  const watched = useRef(new Set<string>());
  const attempts = useRef(new Map<string, number>());
  const abort = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const working = useRef(false);
  const undoGroups = useRef(new Map<string, string | undefined>());
  const live = useRef({ flow, editor, feed, run, availableMicroUsd, billingEnabled, services, t });
  live.current = { flow, editor, feed, run, availableMicroUsd, billingEnabled, services, t };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      abort.current?.abort();
      lock.current = false;
    };
  }, [lock]);

  const { list, ownerId, projectId } = feed;
  const { topUp, filmRuns, dialogOpen } = run;
  const waiting = !list || list.revision > flow.document.revision;
  const activeRun = filmRuns.find(flowRunActive);
  const titles = {
    voice: (shot: string) => t("flowAgent.film.voiceNode", { title: shot }).slice(0, 120),
    music: t("flowAgent.film.musicNode"),
  };
  const quote = (values: FilmValues) =>
    billingEnabled ? quoteFilmAudio(flow.document, values, true) : null;
  const total = proposal ? quote(proposal.values) : null;
  const snapshot = (values: FilmValues) =>
    canonicalFlowValue([getFlowAgentFilmRevision(flow.readDocument()), values]);
  const affordable = (amount: number | null) =>
    !billingEnabled ||
    amount === null ||
    live.current.availableMicroUsd === undefined ||
    amount <= live.current.availableMicroUsd;
  const release = () => {
    lock.current = !!hold.current;
  };

  function fail(next: FilmProposal, reason: FilmProblem) {
    setProblem(reason);
    setProposal((current) => current ?? next);
  }

  function publish(record: FilmRecord, followUp?: string) {
    setRecords((current) => [...current.filter(({ id }) => id !== record.id), record]);
    live.current.run.publish(
      record.report,
      !!followUp && !record.items.some(({ state }) => state === "stopped"),
    );
  }

  function undoStart({ id, before, nodeIds }: Pick<Hold, "id" | "before" | "nodeIds">) {
    const applied = live.current.flow.readDocument();
    if (live.current.editor.undoGroup === FILM_AUDIO_STEP + id) live.current.editor.undo();
    if (live.current.flow.readDocument() !== applied) return;
    live.current.editor.commit(
      (document) => revertFilmAudio(document, before, nodeIds),
      FILM_AUDIO_STEP + id,
    );
  }

  function place(next: FilmProposal) {
    const { id, values } = next;
    const before = flow.readDocument();
    const { undoGroup } = live.current.editor;
    if (undoGroup !== FILM_AUDIO_STEP + id) undoGroups.current.set(id, undoGroup);
    let applied: ReturnType<typeof applyFilmValues> | undefined;
    const committed = live.current.editor.commit((document) => {
      applied = applyFilmValues(document, values, titles);
      return "error" in applied ? document : applied.document;
    }, FILM_AUDIO_STEP + id);
    if (!committed || !applied || "error" in applied) {
      fail(next, applied && "error" in applied ? "missing" : "failed");
      return null;
    }
    return { id, before, nodeIds: applied.nodeIds };
  }

  async function produce(scope: string, item: FilmAudioItem, signal: AbortSignal) {
    if (!ownerId) throw new Error("Signed out");
    const { nodeId } = item;
    const document = flow.readDocument();
    const node = document.nodes.find(({ id }) => id === nodeId);
    if (!node) throw new Error("The audio node was removed");
    const draft = canonicalFlowValue(node.draft);
    const { input } = resolveNodeFlowAudioRequest(document, node, billingEnabled);
    let requestKey = await filmAudioRequestKey(
      scope,
      nodeId,
      input,
      attempts.current.get(nodeId) ?? 0,
    );
    const store = audioClipStorage(ownerId, projectId);
    let clip: ReturnType<typeof store.get> = null;
    if ("durationSeconds" in input) {
      const earlier = store.get(nodeId);
      if (
        earlier &&
        nodeFlowTtsAttemptSignature(earlier.request) !== nodeFlowTtsAttemptSignature(input)
      )
        throw new AudioClipPending();
      requestKey = earlier?.request.requestKey ?? requestKey;
      clip = earlier ?? {
        ownerId,
        projectId,
        nodeId,
        createdAt: Date.now(),
        mediaUrl: node.media?.url ?? null,
        request: { ...input, requestKey },
      };
      store.save(clip);
    }
    try {
      const { approvedMicroUsd, ...payload } = input;
      const asset = await live.current.services.generate(
        "durationSeconds" in input
          ? input
          : {
              ...(payload as Omit<typeof input, "approvedMicroUsd">),
              ...(billingEnabled && { approvedMicroUsd }),
            },
        requestKey,
        ownerId,
        signal,
      );
      const duration = asset.durationSeconds ?? (await live.current.services.seconds(asset.url));
      if (!mounted.current) return;
      const latest = flow.readDocument().nodes.find(({ id }) => id === nodeId);
      const attached =
        latest &&
        canonicalFlowValue(latest.draft) === draft &&
        live.current.editor.updateNode(
          nodeId,
          { media: { id: asset.assetId, url: asset.url, ...(duration && { duration }) } },
          true,
        );
      live.current.editor.setAudioPending(nodeId, false);
      if (clip) store.remove(clip);
      return attached ? asset.assetId : undefined;
    } catch (error) {
      if (!signal.aborted) {
        if (shouldResetNodeFlowTtsAttempt(error))
          attempts.current.set(nodeId, (attempts.current.get(nodeId) ?? 0) + 1);
        const { code } = (error ?? {}) as { code?: string };
        if (clip && (shouldResetNodeFlowTtsAttempt(error) || code === "QUOTE_CHANGED"))
          store.remove(clip);
        promptNodeFlowTtsKey(error);
      }
      throw error;
    }
  }

  async function perform(
    id: string,
    items: FilmAudioItem[],
    {
      followUp,
      earlier,
      editor: quiet = false,
    }: { followUp?: string; earlier?: FilmRecord; editor?: boolean } = {},
  ) {
    const controller = new AbortController();
    abort.current = controller;
    const base: FilmJob = {
      id,
      items,
      total: sumFilmAudio(items),
      cutting: false,
      stopping: false,
    };
    setJob(base);
    setStarting(false);
    for (const { nodeId } of items) editor.setAudioPending(nodeId, true);
    const scope = earlier?.key ?? id;
    const snapshot = flow.readDocument();
    const voices = new Map<string, string>();
    const outcome = await runFilmAudio(items, {
      signal: controller.signal,
      generate: async (item) => {
        const assetId = await produce(scope, item, controller.signal);
        if (assetId && item.kind === "voice") voices.set(item.nodeId, assetId);
      },
      onChange: (next) => {
        if (mounted.current) setJob((current) => current && { ...current, items: next });
      },
    });
    for (const { nodeId } of items) live.current.editor.setAudioPending(nodeId, false);
    if (!mounted.current) return;
    setJob((current) => current && { ...current, cutting: true });
    if (voices.size)
      live.current.editor.commit((document) => {
        const voiceIds = new Set(
          document.nodes
            .filter((node) => node.media && voices.get(node.id) === node.media.id)
            .map((node) => node.id),
        );
        return fitFilmToVoices(document, { snapshot, voiceIds });
      }, FILM_AUDIO_STEP + scope);
    await live.current.flow.save();
    live.current.run.refreshBalance();
    if (!mounted.current) return;
    const latest = new Map(outcome.map((item) => [item.nodeId, item]));
    const summary = summarizeFilm(flow.readDocument());
    const costOf = (made: FilmAudioItem[]) =>
      sumFilmAudio(made.filter(({ state }) => state === "done"));
    setRecords((current) =>
      current.map((record) => {
        if (!record.items.some((item) => item.state !== "done" && latest.has(item.nodeId)))
          return record;
        const next = record.items.map((item) =>
          item.state === "done" ? item : (latest.get(item.nodeId) ?? item),
        );
        return { ...record, items: next, summary, cost: costOf(next) };
      }),
    );
    setJob(null);
    if (earlier) return;
    const record: FilmRecord = {
      id,
      key: id,
      items: outcome,
      summary,
      cost: costOf(outcome),
      report: reportOf(outcome, followUp),
      quiet,
      undone: false,
      ...(quiet && { editor: true }),
    };
    if (quiet) setRecords((current) => [...current, record]);
    else publish(record, followUp);
  }

  async function startPage(next: FilmProposal) {
    const placed = place(next);
    if (!placed) return;
    if (!(await flow.save())) {
      undoStart(placed);
      fail(next, "failed");
      return;
    }
    seen.current.add(next.id);
    startedHere.current.add(next.id);
    setProposal((current) => (current?.id === next.id ? null : current));
    await perform(next.id, filmAudioItems(flow.readDocument(), placed.nodeIds, billingEnabled), {
      followUp: next.action.followUp,
      editor: fromEditor(next.action),
    });
  }

  async function prepareServer(next: FilmProposal, amount: number): Promise<Hold | null> {
    const plan = (document: NodeFlowDocument, nodeIds: string[]) => {
      const baselines = flowRegenerationBaselines(document, nodeIds);
      const target = { id: next.id, title: "", nodeIds, audio: true, regenerate: baselines };
      return { baselines, plan: planNodeFlowGroupExecution(document, target, { billingEnabled }) };
    };
    const trial = applyFilmValues(flow.readDocument(), next.values, titles);
    if ("error" in trial) {
      setProblem("missing");
      return null;
    }
    const preview = plan(trial.document, trial.nodeIds).plan;
    if (!preview?.canRun || preview.totalMicroUsd !== amount) {
      setProblem(preview?.reasons.includes("otherNodeRunning") ? "blocked" : "changed");
      return null;
    }
    const placed = place(next);
    if (!placed) return null;
    if (!(await flow.save())) {
      undoStart(placed);
      setProblem("failed");
      return null;
    }
    const saved = flow.readDocument();
    const { baselines, plan: current } = plan(saved, placed.nodeIds);
    if (!current?.canRun || current.totalMicroUsd !== amount) {
      undoStart(placed);
      setProblem("changed");
      return null;
    }
    return {
      ...placed,
      command: {
        projectId,
        approvalId: crypto.randomUUID(),
        groupId: next.id,
        proposal: next.action,
        nodeIds: placed.nodeIds,
        baselines,
        revision: saved.revision,
        seen: Math.max(0, ...(live.current.feed.list?.runs.map((r) => r.sequence) ?? [])),
        digest: await flowPlanDigest(current),
        caps: flowRunCaps(current),
        total: amount,
      },
    };
  }

  async function startServer(next: FilmProposal, amount: number) {
    const resent = !!hold.current;
    const held = hold.current ?? (await prepareServer(next, amount));
    if (!held) return;
    hold.current = held;
    const sent = flow.readDocument();
    try {
      const accepted = await live.current.feed.approve(
        held.command,
        () => resent || flow.readDocument() === sent,
        true,
      );
      if (hold.current !== held) return;
      hold.current = null;
      if (accepted) settle(next.id);
      else undoStart(held);
    } catch (error) {
      if (hold.current !== held) return;
      if (
        !(error instanceof ApiError) ||
        !error.status ||
        error.status >= 500 ||
        error.status === 408
      ) {
        setProblem("unconfirmed");
        return;
      }
      hold.current = null;
      undoStart(held);
      const need = getDesktopAiNeed(error.code);
      if (need && need !== "cloudBalance") showApiKeyToast(need);
      else if (need || error.status === 402 || error.code === "INSUFFICIENT_BALANCE") {
        setProblem("balance");
        live.current.run.refreshBalance();
      } else setProblem("changed");
    } finally {
      await live.current.feed.refresh();
    }
  }

  const settle = useCallback((id: string) => {
    seen.current.add(id);
    startedHere.current.add(id);
    watched.current.add(id);
    setProposal((current) => (current?.id === id ? null : current));
    setProblem(null);
  }, []);

  async function begin(next: FilmProposal) {
    const held = hold.current;
    if (working.current || (held ? held.id !== next.id : lock.current)) return;
    if (run.occupied() || activeRun || waiting || flow.conflict) return;
    const amount = billingEnabled ? quoteFilmAudio(flow.readDocument(), next.values, true) : 0;
    if (!held && (amount === null || !affordable(amount))) return;
    working.current = true;
    lock.current = true;
    topUp.clear(next.id);
    setProblem(null);
    setStarting(true);
    try {
      if (!held && amount && ownerId && (await live.current.services.purchase(ownerId))) return;
      if (next.server) await startServer(next, amount ?? 0);
      else await startPage(next);
    } catch {
      if (!startedHere.current.has(next.id)) fail(next, "failed");
      else if (mounted.current) setJob(null);
    } finally {
      working.current = false;
      release();
      if (mounted.current) setStarting(false);
    }
  }

  function submit(
    action: RequestFilmAudioAction,
  ): { error: string } | { receipt: FlowAgentRunReceipt } {
    const id = flowProposalKey(action);
    if (isDesktopCloud()) return { error: "Voice and music are unavailable with this AI source." };
    if (lock.current || activeRun || run.occupied() || !list)
      return { error: "Nothing was requested. An earlier request is still running." };
    if (seen.current.has(id) || filmRuns.some(({ groupId }) => groupId === id))
      return { error: "This proposal was already requested." };
    const document = flow.readDocument();
    if (getFlowAgentFilmRevision(document) !== action.expectedRevision)
      return { error: "The user changed the film after you read it. Nothing was requested." };
    const values = filmValues(document, action);
    const applied = applyFilmValues(document, values, titles);
    if ("error" in applied) return { error: `Nothing was requested. ${applied.error}` };
    const amount = billingEnabled ? quoteFilmAudio(document, values, true) : null;
    if (billingEnabled && amount === null)
      return { error: "Nothing was requested. The price cannot be estimated." };
    if (proposal) topUp.clear(proposal.id);
    const next = { id, action, values, server: list.enabled };
    const automatic = canAutoGenerate(run.mode, amount, availableMicroUsd);
    setProblem(null);
    setProposal(next);
    if (automatic) void begin(next);
    else seen.current.add(id);
    const clips = action.lines.map(({ nodeId }) => nodeId);
    const first = applied.document.timeline?.shots[0].nodeId;
    return {
      receipt: {
        state: automatic && !next.server ? "started" : "awaiting_approval",
        ...(automatic && { automatic }),
        nodeIds: [...new Set(clips.length || !first ? clips : [first])],
        totalMicroUsd: amount,
      },
    };
  }

  const heldRun = filmRuns.find(({ groupId }) => groupId === hold.current?.id);
  useEffect(() => {
    if (!heldRun) return;
    hold.current = null;
    lock.current = false;
    settle(heldRun.groupId);
  }, [heldRun, lock, settle]);

  useEffect(() => {
    if (proposal || waiting || lock.current || !list) return;
    const intent = topUp.read();
    const film = intent?.action._type === "request_film_audio" ? intent : undefined;
    const saved = list.proposal?._type === "request_film_audio" ? list.proposal : undefined;
    const action =
      saved ??
      (film &&
      !film.server &&
      film.action._type === "request_film_audio" &&
      (!list.enabled || fromEditor(film.action))
        ? film.action
        : undefined);
    if (!action || action.projectId !== projectId) return;
    const id = flowProposalKey(action);
    if (seen.current.has(id) || filmRuns.some(({ groupId }) => groupId === id)) return;
    const document = flow.readDocument();
    const edited = film && flowProposalKey(film.action) === id ? film.edited : undefined;
    const values = edited ?? filmValues(document, action);
    if ("error" in applyFilmValues(document, values, { voice: (title) => title, music: "-" }))
      return;
    setProposal({ id, action, values, server: list.enabled && !fromEditor(action) });
    setProblem(null);
  }, [proposal, waiting, list, topUp, projectId, filmRuns, flow, lock]);

  useEffect(() => {
    if (!proposal || waiting || !list) return;
    const intent = topUp.read();
    if (intent?.action._type !== "request_film_audio") return;
    const id = flowProposalKey(intent.action);
    if (id !== proposal.id) {
      topUp.clear(id);
      return;
    }
    if (
      !billingEnabled ||
      flow.conflict ||
      intent.server !== (list.enabled && !fromEditor(proposal.action)) ||
      intent.total !== total ||
      intent.snapshot !== snapshot(proposal.values)
    ) {
      topUp.clear(id);
      setProblem("changed");
      return;
    }
    if (dialogOpen || starting || lock.current || run.occupied()) return;
    if (!canAutoGenerate("automatic", total, availableMicroUsd)) return;
    void begin(proposal);
  });

  const pendingIds = (activeRun?.steps ?? [])
    .map(({ nodeId }) => nodeId)
    .filter((id) => flow.document.nodes.some((node) => node.id === id && node.type === "audio"))
    .join("\n");
  const { setAudioPending } = editor;
  useEffect(() => {
    const ids = pendingIds ? pendingIds.split("\n") : [];
    for (const id of ids) setAudioPending(id, true);
    return () => {
      for (const id of ids) setAudioPending(id, false);
    };
  }, [pendingIds, setAudioPending]);

  if (activeRun) watched.current.add(activeRun.groupId);
  const [newest] = filmRuns;
  useEffect(() => {
    if (!newest || flowRunActive(newest) || records.some(({ id }) => id === newest.id)) return;
    if (waiting || flow.document.revision < (newest.projectedRevision ?? 0)) return;
    const document = flow.readDocument();
    const fresh = watched.current.has(newest.groupId);
    const media = new Map(document.nodes.map((node) => [node.id, node.media]));
    const items = filmRunItems(newest, document, billingEnabled).map((item): FilmAudioItem => {
      const recorded = !fresh && item.state !== "done" && !!media.get(item.nodeId);
      return recorded ? { ...item, state: "done" } : item;
    });
    if (!fresh && !items.some(({ nodeId }) => media.has(nodeId))) return;
    const done = items.filter(({ state }) => state === "done");
    setRecords((current) => [
      ...current,
      {
        id: newest.id,
        key: newest.groupId,
        items,
        summary: summarizeFilm(document),
        cost: sumFilmAudio(done) ?? (done.length === items.length ? newest.total : null),
        report: reportOf(items),
        quiet: !fresh,
        undone: false,
      },
    ]);
  }, [newest, records, waiting, flow, billingEnabled]);

  const activeItems = activeRun ? filmRunItems(activeRun, flow.document, billingEnabled) : [];
  const failedIds = new Set<string>();
  for (const { items } of records)
    for (const { nodeId, state } of items) {
      if (state === "done") failedIds.delete(nodeId);
      else failedIds.add(nodeId);
    }
  const present = new Set(flow.document.nodes.map(({ id }) => id));
  for (const id of failedIds) if (!present.has(id)) failedIds.delete(id);
  const failedItems = (record: FilmRecord) =>
    record.items.filter(({ state, nodeId }) => state !== "done" && failedIds.has(nodeId));
  const failedKey = [...failedIds].sort().join("\n");
  const failedVoiceIds = useMemo(
    () => new Set(failedKey ? failedKey.split("\n") : []),
    [failedKey],
  );

  async function requestVoice(shotId: string, text: string): Promise<"started" | "panel" | "busy"> {
    const document = flow.readDocument();
    const shot = document.timeline?.shots.find(({ nodeId }) => nodeId === shotId);
    const action: RequestFilmAudioAction = {
      _type: "request_film_audio",
      runId: crypto.randomUUID(),
      projectId,
      toolCallId: EDITOR_CALL,
      expectedRevision: getFlowAgentFilmRevision(document),
      voice: filmShotVoice(document, { voiceoverNodeId: shot?.voiceoverNodeId }),
      lines: [{ nodeId: shotId, text }],
    };
    const next: FilmProposal = {
      id: flowProposalKey(action),
      action,
      values: filmValues(document, action),
      server: false,
    };
    if (isDesktopCloud()) {
      showApiKeyToast("cloudFeature");
      return "busy";
    }
    if (lock.current || working.current || activeRun || waiting || run.occupied()) {
      toast.info(t("runBusy"));
      return "busy";
    }
    const amount = billingEnabled ? quoteFilmAudio(document, next.values, true) : 0;
    if (!affordable(amount)) {
      if (proposal) openRechargeDialog("insufficient_balance");
      else setProposal(next);
      return "panel";
    }
    await begin(next);
    return startedHere.current.has(next.id) ? "started" : "panel";
  }

  async function retry(id: string) {
    const record = records.find((item) => item.id === id);
    if (!record || lock.current || starting || job || activeRun || run.occupied()) return;
    if (waiting || flow.conflict) return;
    const items = filmAudioItems(
      flow.readDocument(),
      failedItems(record).map(({ nodeId }) => nodeId),
      billingEnabled,
    );
    const amount = billingEnabled ? sumFilmAudio(items) : 0;
    if (items.length === 0 || amount === null) return;
    if (!affordable(amount)) {
      setResumeRetry(id);
      openRechargeDialog("insufficient_balance");
      return;
    }
    setResumeRetry(null);
    lock.current = true;
    try {
      await perform(id, items, { earlier: record });
    } finally {
      release();
      if (mounted.current) setJob(null);
    }
  }
  const resumable = records.find(({ id }) => id === resumeRetry);
  const resumeCost = resumable ? sumFilmAudio(failedItems(resumable)) : null;
  useEffect(() => {
    if (!resumable || dialogOpen || run.occupied() || lock.current) return;
    if (canAutoGenerate("automatic", resumeCost, availableMicroUsd)) void retry(resumable.id);
  });

  const making = job?.items ?? activeItems;
  return {
    requestVoice,
    failedVoiceIds,
    generatingIds: making
      .filter(({ state }) => state === "queued" || state === "active")
      .map(({ nodeId }) => nodeId),
    isGenerating: (nodeId: string): boolean | undefined => {
      const item = making.find((entry) => entry.nodeId === nodeId);
      return item && (item.state === "queued" || item.state === "active");
    },
    proposal,
    total,
    quote,
    problem,
    starting,
    held: !!hold.current,
    waiting,
    job,
    activeRun,
    activeItems,
    records,
    busy: starting || !!job || !!activeRun || !!hold.current,
    continuable: filmRuns.filter(({ agent }) => agent?.followUp),
    startedHere: (key: string) => startedHere.current.has(key),
    billingEnabled,
    availableMicroUsd,
    submit,
    edit: (values: FilmValues) => {
      if (lock.current || !proposal) return;
      topUp.clear(proposal.id);
      setProblem(null);
      setProposal({ ...proposal, values });
    },
    approve: () => (proposal ? begin(proposal) : Promise.resolve()),
    recharge: () => {
      if (!proposal || total === null || waiting || lock.current) return;
      topUp.remember({
        action: proposal.action,
        edited: proposal.values,
        server: proposal.server,
        total,
        snapshot: snapshot(proposal.values),
      });
      openRechargeDialog("insufficient_balance");
    },
    dismiss: () => {
      if (lock.current || !proposal) return;
      seen.current.add(proposal.id);
      topUp.clear(proposal.id);
      setProblem(null);
      setProposal(null);
    },
    stop: async () => {
      if (!activeRun) {
        setJob((current) => current && { ...current, stopping: true });
        abort.current?.abort();
        return;
      }
      try {
        await feed.stop(activeRun.id);
      } catch {
        toast.error(t("groupExecution.stopFailed"));
      }
      await feed.refresh();
    },
    failedItems,
    retry,
    acceptFailure: (id: string) => {
      setResumeRetry(null);
      setRecords((current) =>
        current.map((record) => (record.id === id ? { ...record, accepted: true } : record)),
      );
    },
    canUndo: (record: FilmRecord) =>
      !record.undone && !lock.current && editor.undoGroup === FILM_AUDIO_STEP + record.key,
    undo: (record: FilmRecord) => {
      if (lock.current || editor.undoGroup !== FILM_AUDIO_STEP + record.key) return;
      const before = flow.readDocument();
      editor.undo();
      if (flow.readDocument() === before) return;
      const runId = record.key.split(":")[1] ?? "";
      if (undoGroups.current.get(record.key) === flowAgentUndoGroup(runId)) editor.undo();
      setRecords((current) =>
        current.map((item) => (item.id === record.id ? { ...item, undone: true } : item)),
      );
    },
  };
}

export type FlowAgentFilmController = ReturnType<typeof useFlowAgentFilm>;
