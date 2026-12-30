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
  isFlowAudio,
  type NodeFlowDocument,
  planNodeFlowGroupExecution,
  type RequestFilmAudioAction,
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
  type FilmAudioAsset,
  type FilmAudioItem,
  type FilmValues,
  filmAudioItems,
  filmItemKey,
  filmItemValues,
  filmMediaMarks,
  filmValues,
  matchesFilmApproval,
  matchesFilmItem,
  readFilmAudioSeconds,
  revertFilmAudio,
  runFilmAudio,
  sumFilmAudio,
} from "@/lib/flow-agent-film-audio";
import { type FilmSummary, summarizeFilm } from "@/lib/flow-agent-film-summary";
import { canAutoGenerate, flowApprovalRejected } from "@/lib/flow-agent-run";
import { flowAgentUndoGroup } from "@/lib/node-flow-agent-graph";
import { FILM_AUDIO_STEP } from "@/lib/node-flow-history";
import {
  AudioClipPending,
  audioClipStorage,
  generateNodeFlowVoiceover,
  nodeFlowAudioRequestKey,
  nodeFlowTtsAttemptSignature,
} from "@/lib/node-flow-tts";
import {
  promptNodeFlowTtsKey,
  SPENT_TTS_KEY_CODES,
  shouldResetNodeFlowTtsAttempt,
} from "@/lib/node-flow-tts-error";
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

export type FilmProblem =
  | "paused"
  | "changed"
  | "balance"
  | "unconfirmed"
  | "failed"
  | "blocked"
  | "missing";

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
  unsaved?: boolean;
  accepted?: boolean;
  editor?: boolean;
}

interface Placement {
  id: string;
  before: NodeFlowDocument;
  nodeIds: string[];
  items: FilmAudioItem[];
}

interface Hold extends Placement {
  command: FlowApproval;
}

const MAX_SPENT_KEYS = 10;
const paidFor = ({ state }: FilmAudioItem) => state === "done" || state === "detached";

type Editor = Pick<
  NodeFlowEditor,
  "commit" | "undo" | "undoSteps" | "updateNode" | "setAudioPending"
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
      result:
        state === "done"
          ? "succeeded"
          : state === "failed" || state === "detached"
            ? "failed"
            : "not_started",
      ...(code && state === "failed" && { error: code }),
      ...(state === "detached" && {
        error: "Generated and saved in Assets, but not placed in the film: the canvas changed.",
      }),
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
  flow: Pick<
    ReturnType<typeof useNodeFlow>,
    "document" | "readDocument" | "save" | "conflict" | "dirty" | "saving"
  >;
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
  const frozen = useRef<string[]>([]);
  const approvals = useRef(new Map<string, FilmAudioItem[]>());
  const [frozenIds, setFrozenIds] = useState<string[]>([]);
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
  const marks = useMemo(() => filmMediaMarks(ownerId, projectId), [ownerId, projectId]);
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

  function freeze(ids: string[]) {
    for (const id of frozen.current)
      if (!ids.includes(id)) live.current.editor.setAudioPending(id, false);
    for (const id of ids) live.current.editor.setAudioPending(id, true);
    frozen.current = ids;
    if (mounted.current) setFrozenIds(ids);
  }

  function undoStart({ id, before, nodeIds }: Placement) {
    freeze([]);
    const applied = flow.readDocument();
    if (live.current.editor.undoSteps()[0] === FILM_AUDIO_STEP + id) live.current.editor.undo();
    if (flow.readDocument() !== applied) return;
    live.current.editor.commit(
      (document) => revertFilmAudio(document, before, nodeIds),
      FILM_AUDIO_STEP + id,
    );
  }

  function place({ id, values }: FilmProposal): Placement | FilmProblem {
    const before = flow.readDocument();
    let applied: ReturnType<typeof applyFilmValues> | undefined;
    const committed = live.current.editor.commit((document) => {
      applied = applyFilmValues(document, values, titles);
      return "error" in applied ? document : applied.document;
    }, FILM_AUDIO_STEP + id);
    if (!committed || !applied || "error" in applied)
      return applied && "error" in applied ? "missing" : "failed";
    const { nodeIds } = applied;
    freeze(nodeIds);
    const placed = flow.readDocument();
    marks.save(placed, nodeIds);
    return { id, before, nodeIds, items: filmAudioItems(placed, nodeIds, billingEnabled) };
  }

  function attach(item: FilmAudioItem, asset: FilmAudioAsset): Partial<FilmAudioItem> {
    const placed =
      matchesFilmItem(flow.readDocument(), item) &&
      live.current.editor.updateNode(item.nodeId, { media: asset }, true);
    const media = flow.readDocument().nodes.find(({ id }) => id === item.nodeId)?.media;
    return placed || media?.id === asset.id ? { asset } : { asset, state: "detached" };
  }

  async function produce(
    item: FilmAudioItem,
    signal: AbortSignal,
  ): Promise<Partial<FilmAudioItem> | undefined> {
    if (item.asset) return attach(item, item.asset);
    const { nodeId, input, signature } = item;
    const document = flow.readDocument();
    if (!ownerId || !input || !matchesFilmItem(document, item))
      throw new ApiError("The approved audio changed", "FLOW_CHANGED", undefined, 409);
    const media = document.nodes.find(({ id }) => id === nodeId)?.media;
    const store = audioClipStorage(ownerId, projectId);
    const spentKey = `${nodeId}:${signature}`;
    for (let spent = 0; ; spent += 1) {
      const attempt = attempts.current.get(spentKey) ?? 0;
      let requestKey = await nodeFlowAudioRequestKey({
        projectId,
        nodeId,
        mediaId: media?.id,
        input,
        attempt,
      });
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
          mediaUrl: media?.url ?? null,
          request: { ...input, requestKey },
        };
        store.save(clip);
      }
      try {
        signal.throwIfAborted();
        const { approvedMicroUsd, ...payload } = input;
        const made = await live.current.services.generate(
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
        const duration = made.durationSeconds ?? (await live.current.services.seconds(made.url));
        if (!mounted.current) return;
        return attach(item, { id: made.assetId, url: made.url, ...(duration && { duration }) });
      } catch (error) {
        if (signal.aborted) throw error;
        const code = (error as { code?: string } | null)?.code ?? "";
        const reset = shouldResetNodeFlowTtsAttempt(error);
        if (reset) attempts.current.set(spentKey, attempt + 1);
        if (clip && (reset || code === "QUOTE_CHANGED")) store.remove(clip);
        if (SPENT_TTS_KEY_CODES.has(code) && spent < MAX_SPENT_KEYS) continue;
        promptNodeFlowTtsKey(error);
        throw error;
      }
    }
  }

  function forgetClips(items: readonly FilmAudioItem[]) {
    if (!ownerId) return;
    const store = audioClipStorage(ownerId, projectId);
    for (const { nodeId, kind } of items.filter(paidFor)) {
      const clip = kind === "music" ? store.get(nodeId) : null;
      if (clip) store.remove(clip);
    }
  }

  async function perform(
    id: string,
    items: FilmAudioItem[],
    {
      followUp,
      earlier,
      step = id,
      editor: quiet = false,
    }: { followUp?: string; earlier?: FilmRecord; step?: string; editor?: boolean } = {},
  ) {
    const controller = new AbortController();
    abort.current = controller;
    const base: FilmJob = {
      id,
      items,
      total: sumFilmAudio(items.filter(({ asset }) => !asset)),
      cutting: false,
      stopping: false,
    };
    setJob(base);
    setStarting(false);
    freeze(items.map(({ nodeId }) => nodeId));
    const approvedFilm = flow.readDocument();
    const outcome = await runFilmAudio(items, {
      signal: controller.signal,
      generate: (item) => produce(item, controller.signal),
      onChange: (next) => {
        if (mounted.current) setJob((current) => current && { ...current, items: next });
      },
    });
    if (!mounted.current) return;
    setJob((current) => current && { ...current, cutting: true });
    const voices = new Map(
      outcome
        .filter(({ kind, state }) => kind === "voice" && state === "done")
        .map(({ nodeId, asset }) => [nodeId, asset?.id]),
    );
    if (voices.size)
      live.current.editor.commit((document) => {
        const voiceIds = new Set(
          document.nodes
            .filter((node) => node.media && voices.get(node.id) === node.media.id)
            .map((node) => node.id),
        );
        return fitFilmToVoices(document, { snapshot: approvedFilm, voiceIds });
      }, FILM_AUDIO_STEP + step);
    const saved = await live.current.flow.save();
    freeze([]);
    if (saved) forgetClips(outcome);
    else forgetClips(outcome.filter(({ state }) => state === "detached"));
    live.current.run.refreshBalance();
    if (!mounted.current) return;
    const latest = new Map(outcome.map((item) => [item.nodeId, item]));
    const byKey = new Map(outcome.map((item) => [filmItemKey(item), item]));
    const summary = summarizeFilm(flow.readDocument());
    const unsaved = !saved && outcome.some(({ state }) => state === "done");
    const costOf = (made: FilmAudioItem[]) => sumFilmAudio(made.filter(paidFor));
    setRecords((current) =>
      current.map((record) => {
        const renew = (item: FilmAudioItem) =>
          item.state === "done"
            ? undefined
            : (latest.get(item.nodeId) ??
              (record.id === earlier?.id ? byKey.get(filmItemKey(item)) : undefined));
        if (!record.items.some(renew)) return record;
        const next = record.items.map((item) => renew(item) ?? item);
        return { ...record, items: next, summary, cost: costOf(next), unsaved };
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
      unsaved,
      ...(quiet && { editor: true }),
    };
    if (quiet) setRecords((current) => [...current, record]);
    else publish(record, followUp);
  }

  const approvalHolds = (items: readonly FilmAudioItem[]) =>
    items.every((item) => matchesFilmApproval(flow.readDocument(), item, billingEnabled));

  async function startPage(next: FilmProposal) {
    const placed = place(next);
    if (typeof placed === "string") return fail(next, placed);
    const saved = await flow.save();
    if (!saved || !approvalHolds(placed.items)) {
      undoStart(placed);
      return fail(next, saved ? "changed" : "failed");
    }
    seen.current.add(next.id);
    startedHere.current.add(next.id);
    setProposal((current) => (current?.id === next.id ? null : current));
    await perform(next.id, placed.items, {
      followUp: next.action.followUp,
      editor: fromEditor(next.action),
    });
  }

  async function prepareServer(next: FilmProposal, amount: number): Promise<Hold | null> {
    const planFor = (document: NodeFlowDocument, nodeIds: string[]) => {
      const baselines = flowRegenerationBaselines(document, nodeIds);
      const target = { id: next.id, title: "", nodeIds, audio: true, regenerate: baselines };
      return { baselines, plan: planNodeFlowGroupExecution(document, target, { billingEnabled }) };
    };
    const trial = applyFilmValues(flow.readDocument(), next.values, titles);
    if ("error" in trial) {
      fail(next, "missing");
      return null;
    }
    const preview = planFor(trial.document, trial.nodeIds).plan;
    if (!preview?.canRun || preview.totalMicroUsd !== amount) {
      fail(next, preview?.reasons.includes("otherNodeRunning") ? "blocked" : "changed");
      return null;
    }
    const placed = place(next);
    if (typeof placed === "string") {
      fail(next, placed);
      return null;
    }
    const approved = planFor(flow.readDocument(), placed.nodeIds).plan;
    if (!(await flow.save())) {
      undoStart(placed);
      fail(next, "failed");
      return null;
    }
    const saved = flow.readDocument();
    const { baselines, plan: current } = planFor(saved, placed.nodeIds);
    const digest = current && (await flowPlanDigest(current));
    if (
      !current?.canRun ||
      !digest ||
      !approved ||
      digest !== (await flowPlanDigest(approved)) ||
      current.totalMicroUsd !== amount ||
      flow.readDocument() !== saved ||
      !approvalHolds(placed.items)
    ) {
      undoStart(placed);
      fail(next, "changed");
      return null;
    }
    approvals.current.set(next.id, placed.items);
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
        digest,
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
      if (!accepted && resent) return setProblem("unconfirmed");
      hold.current = null;
      if (accepted) settle(next.id);
      else undoStart(held);
    } catch (error) {
      if (hold.current !== held) return;
      if (!flowApprovalRejected(error, resent)) return setProblem("unconfirmed");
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
    if (!held && (run.occupied() || activeRun || waiting || flow.conflict)) return;
    const amount = billingEnabled ? quoteFilmAudio(flow.readDocument(), next.values, true) : 0;
    if (!held && (amount === null || !affordable(amount))) return;
    working.current = true;
    lock.current = true;
    topUp.clear(next.id);
    setProblem(null);
    setStarting(true);
    try {
      if (!held && amount && ownerId && (await live.current.services.purchase(ownerId)))
        return fail(next, "paused");
      if (next.server) await startServer(next, amount ?? 0);
      else await startPage(next);
    } catch {
      if (!startedHere.current.has(next.id)) fail(next, "failed");
      else if (mounted.current) setJob(null);
    } finally {
      working.current = false;
      release();
      if (!hold.current) freeze([]);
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
    const automatic =
      !waiting && !flow.conflict && canAutoGenerate(run.mode, amount, availableMicroUsd);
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

  const resume = useRef<() => Promise<void>>(undefined);
  resume.current = async () => {
    if (proposal) await begin(proposal);
  };

  const heldRun = filmRuns.find(({ groupId }) => groupId === hold.current?.id);
  useEffect(() => {
    if (!heldRun) return;
    hold.current = null;
    lock.current = false;
    frozen.current = [];
    setFrozenIds([]);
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
    void topUp.claim(id).then((claimed) => {
      if (claimed) void resume.current?.();
    });
  });

  const pendingIds = [...(activeRun?.steps ?? []).map(({ nodeId }) => nodeId), ...frozenIds]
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
      if (!fresh)
        return item.state !== "done" && marks.renewed(document, item.nodeId)
          ? { ...item, state: "done" }
          : item;
      const { state, code, uncharged, microUsd } = item;
      const approved = approvals.current
        .get(newest.groupId)
        ?.find(({ nodeId }) => nodeId === item.nodeId);
      const known = approved ? { ...approved, state, code, uncharged, microUsd } : item;
      const receipt = newest.steps.find(({ nodeId }) => nodeId === item.nodeId)?.receipt;
      const asset = isFlowAudio(receipt) ? receipt.media : null;
      return state === "done" && asset && media.get(item.nodeId)?.id !== asset.id
        ? { ...known, state: "detached", asset }
        : known;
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
  }, [newest, records, waiting, flow, billingEnabled, marks]);

  const activeItems = activeRun ? filmRunItems(activeRun, flow.document, billingEnabled) : [];
  const last = new Map<string, FilmAudioItem>();
  for (const { items } of records) for (const item of items) last.set(filmItemKey(item), item);
  const inFilm = new Set(flow.document.timeline?.shots.map(({ nodeId }) => nodeId));
  const isFailed = ({ state }: FilmAudioItem) => state === "failed" || state === "stopped";
  const unresolved = (item: FilmAudioItem) => {
    const newest = last.get(filmItemKey(item));
    return (
      (item.kind === "music" || !item.clipId || inFilm.has(item.clipId)) &&
      (!newest || !paidFor(newest))
    );
  };
  const failedItems = (record: FilmRecord) =>
    record.items.filter((item) => isFailed(item) && unresolved(item));
  const failedKey = [...last.values()]
    .filter((item) => isFailed(item) && flow.document.nodes.some(({ id }) => id === item.nodeId))
    .map(({ nodeId }) => nodeId)
    .sort()
    .join("\n");
  const failedVoiceIds = useMemo(
    () => new Set(failedKey ? failedKey.split("\n") : []),
    [failedKey],
  );

  function localProposal(values: (document: NodeFlowDocument) => FilmValues): FilmProposal {
    const document = flow.readDocument();
    const { captions: _captions, ...request } = values(document);
    const action: RequestFilmAudioAction = {
      _type: "request_film_audio",
      runId: crypto.randomUUID(),
      projectId,
      toolCallId: EDITOR_CALL,
      expectedRevision: getFlowAgentFilmRevision(document),
      ...request,
    };
    return { id: flowProposalKey(action), action, values: values(document), server: false };
  }
  const captionsOf = (document: NodeFlowDocument) => document.timeline?.captions !== false;

  async function requestVoice(shotId: string, text: string): Promise<"started" | "panel" | "busy"> {
    const next = localProposal((document) => {
      const shot = document.timeline?.shots.find(({ nodeId }) => nodeId === shotId);
      return {
        voice: filmShotVoice(document, { voiceoverNodeId: shot?.voiceoverNodeId }),
        lines: [{ nodeId: shotId, text }],
        captions: captionsOf(document),
      };
    });
    if (isDesktopCloud()) {
      showApiKeyToast("cloudFeature");
      return "busy";
    }
    if (lock.current || working.current || activeRun || waiting || run.occupied()) {
      toast.info(t("runBusy"));
      return "busy";
    }
    const amount = billingEnabled ? quoteFilmAudio(flow.readDocument(), next.values, true) : 0;
    if (!affordable(amount)) {
      if (proposal) openRechargeDialog("insufficient_balance");
      else setProposal(next);
      return "panel";
    }
    await begin(next);
    return startedHere.current.has(next.id) ? "started" : "panel";
  }

  function requestVoices(lines: FilmValues["lines"]): boolean {
    const [first] = lines;
    if (!first) return false;
    if (isDesktopCloud()) {
      showApiKeyToast("cloudFeature");
      return false;
    }
    if (lock.current || working.current || activeRun || waiting || run.occupied()) {
      toast.info(t("runBusy"));
      return false;
    }
    setProposal(
      localProposal((document) => {
        const shot = document.timeline?.shots.find(({ nodeId }) => nodeId === first.nodeId);
        return {
          voice: filmShotVoice(document, { voiceoverNodeId: shot?.voiceoverNodeId }),
          lines,
          captions: captionsOf(document),
        };
      }),
    );
    return true;
  }

  const idle = () => !lock.current && !working.current && !activeRun && !run.occupied() && !waiting;

  async function resumeRecord(record: FilmRecord, items: FilmAudioItem[], step?: string) {
    lock.current = true;
    try {
      await perform(record.id, items, { earlier: record, step: step ?? record.key });
    } finally {
      freeze([]);
      release();
      if (mounted.current) setJob(null);
    }
  }

  async function retry(id: string) {
    const record = records.find((item) => item.id === id);
    if (!record || !idle() || flow.conflict) return;
    const items = failedItems(record);
    if (items.length === 0) return;
    const amount = billingEnabled ? sumFilmAudio(items) : 0;
    if (amount === null || !approvalHolds(items)) {
      setResumeRetry(null);
      if (proposal) {
        toast.info(t("runBusy"));
        return;
      }
      setProposal(localProposal((document) => filmItemValues(items, captionsOf(document))));
      setProblem("changed");
      return;
    }
    if (!affordable(amount)) {
      setResumeRetry(id);
      openRechargeDialog("insufficient_balance");
      return;
    }
    setResumeRetry(null);
    await resumeRecord(record, items);
  }

  async function putInFilm(id: string) {
    const record = records.find((item) => item.id === id);
    const items = record?.items.filter(({ state }) => state === "detached") ?? [];
    if (!record || !idle() || flow.conflict || items.length === 0) return;
    const next = localProposal((document) => filmItemValues(items, captionsOf(document)));
    const placed = place(next);
    if (typeof placed === "string") {
      toast.error(
        t(placed === "missing" ? "flowAgent.film.missing" : "flowAgent.film.startFailed"),
      );
      return;
    }
    const assets = new Map(items.map((item) => [filmItemKey(item), item.asset]));
    const ready = placed.items.map((item) => ({ ...item, asset: assets.get(filmItemKey(item)) }));
    await resumeRecord(record, ready, next.id);
  }

  const markSaved = useCallback(
    () => setRecords((current) => current.map((item) => ({ ...item, unsaved: false }))),
    [],
  );
  async function saveAgain() {
    if (await flow.save()) {
      for (const { items, unsaved } of records) if (unsaved) forgetClips(items);
      markSaved();
    } else toast.error(t("saveFailed"));
  }
  const settledSave = !flow.dirty && !flow.saving && records.some(({ unsaved }) => unsaved);
  useEffect(() => {
    if (settledSave) markSaved();
  }, [settledSave, markSaved]);

  const resumable = records.find(({ id }) => id === resumeRetry);
  const resumeCost = resumable ? sumFilmAudio(failedItems(resumable)) : null;
  useEffect(() => {
    if (!resumable || dialogOpen || run.occupied() || lock.current) return;
    if (canAutoGenerate("automatic", resumeCost, availableMicroUsd)) void retry(resumable.id);
  });

  const ownSteps = (record: FilmRecord) => {
    const steps = editor.undoSteps();
    const own = FILM_AUDIO_STEP + record.key;
    const end = steps.findIndex((step) => step !== own);
    const count = end < 0 ? steps.length : end;
    return steps.slice(count).includes(own) ? 0 : count;
  };

  const making = job?.items ?? activeItems;
  return {
    requestVoice,
    requestVoices,
    ready: !waiting,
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
    putInFilm,
    saveAgain,
    renewed: (nodeId: string) => marks.renewed(flow.document, nodeId),
    canUndo: (record: FilmRecord) => !record.undone && !lock.current && ownSteps(record) > 0,
    undo: (record: FilmRecord) => {
      if (lock.current) return;
      const revert = () => {
        const before = flow.readDocument();
        editor.undo();
        return flow.readDocument() !== before;
      };
      const count = ownSteps(record);
      if (count === 0) return;
      for (let step = 0; step < count; step += 1) if (!revert()) return;
      const runId = record.key.split(":")[1] ?? "";
      if (editor.undoSteps()[0] === flowAgentUndoGroup(runId)) revert();
      setRecords((current) =>
        current.map((item) => (item.id === record.id ? { ...item, undone: true } : item)),
      );
    },
  };
}

export type FlowAgentFilmController = ReturnType<typeof useFlowAgentFilm>;
