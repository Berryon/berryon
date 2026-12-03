import {
  type AgentComposerSegment,
  type AgentGenerationOverrides,
  type AgentSteeringApplied,
  agentComposerContentSchema,
  agentGenerationOverridesSchema,
} from "@repo/shared";
import type { JSONContent } from "@tiptap/core";
import { create } from "zustand";
import {
  hasComposerContent,
  type SerializedComposerDocument,
  serializeComposerDocument,
} from "@/components/canvas/chat-composer-document";
import { createAgentSubmissionFingerprint } from "@/lib/agent/agent-submission";

import { type HomeSubmission, homeSubmissionSchema } from "@/lib/home-skill-submission";

export type AgentAppendPauseReason =
  | "stopped"
  | "failed"
  | "blocked"
  | "limit_reached"
  | "disconnected"
  | "reloaded"
  | "switched"
  | "gated"
  | "uncertain";
export interface AgentAppendSnapshot {
  homeSubmission?: HomeSubmission;
  document: SerializedComposerDocument;
  moodboardId: string | null;
  generationOverrides?: AgentGenerationOverrides;
}
export interface AgentAppendQueueItem {
  id: string;
  clientSubmissionId: string;
  snapshot: AgentAppendSnapshot;
  createdAt: string;
  status: "queued" | "sending" | "uncertain";
}
export interface AgentAppendSteer extends Omit<AgentAppendQueueItem, "status"> {
  runId: string;
  status: "sending" | "uncertain" | "accepted" | "applied";
  inputId?: string;
  userMessageId?: string;
  terminal?: boolean;
  requeueable?: boolean;
}
export interface AgentAppendOwner {
  userId: string;
  projectId: string;
}
export interface AgentAppendQueueState {
  owner: AgentAppendOwner | null;
  items: AgentAppendQueueItem[];
  pendingSteers: AgentAppendSteer[];
  pauseReason: AgentAppendPauseReason | null;
  activeSubmission: (AgentAppendQueueItem & { runId?: string; accepted?: boolean }) | null;
}
const empty = (): AgentAppendQueueState => ({
  owner: null,
  items: [],
  pendingSteers: [],
  pauseReason: null,
  activeSubmission: null,
});
export const useAgentAppendQueue = create<AgentAppendQueueState>()(() => empty());
export const sameAppendOwner = (left: AgentAppendOwner | null, right: AgentAppendOwner | null) =>
  left?.userId === right?.userId && left?.projectId === right?.projectId;
export const appendSnapshotFingerprint = (snapshot: AgentAppendSnapshot) =>
  createAgentSubmissionFingerprint({ content: snapshot.document.content });
export function hasUnresolvedAppendInput(owner: AgentAppendOwner, content: AgentComposerSegment[]) {
  const state = useAgentAppendQueue.getState();
  if (!sameAppendOwner(state.owner, owner)) return false;
  const fingerprint = createAgentSubmissionFingerprint({ content });
  return [
    ...state.items.filter((item) => item.status !== "queued"),
    ...state.pendingSteers.filter((item) => item.status !== "applied"),
    ...(state.activeSubmission ? [state.activeSubmission] : []),
  ].some((item) => appendSnapshotFingerprint(item.snapshot) === fingerprint);
}
const key = (owner: AgentAppendOwner) =>
  `berryon-agent-append:${encodeURIComponent(owner.userId)}:${encodeURIComponent(owner.projectId)}`;
const guid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

function isEditorDocument(value: unknown): value is JSONContent {
  let remaining = 1000;
  const visit = (node: unknown, depth: number): boolean => {
    if (--remaining < 0 || depth > 12 || !node || typeof node !== "object") return false;
    const item = node as JSONContent;
    if (
      ![
        "doc",
        "paragraph",
        "text",
        "hardBreak",
        "composerReference",
        "composerSkill",
        "composerPin",
      ].includes(item.type ?? "")
    )
      return false;
    if (item.type === "text" && (typeof item.text !== "string" || item.text.length > 10_000))
      return false;
    return (
      item.content === undefined ||
      (Array.isArray(item.content) && item.content.every((child) => visit(child, depth + 1)))
    );
  };
  return visit(value, 0) && (value as JSONContent).type === "doc";
}

export function normalizeAppendSnapshot(value: unknown): AgentAppendSnapshot | null {
  try {
    if (!value || typeof value !== "object" || JSON.stringify(value).length > 80_000) return null;
    const input = value as AgentAppendSnapshot;
    if (!isEditorDocument(input.document?.editorJson)) return null;
    const document = serializeComposerDocument(structuredClone(input.document.editorJson));
    if (
      !hasComposerContent(document.content) ||
      !agentComposerContentSchema.safeParse(document.content).success
    )
      return null;
    if (document.skill?.version && document.skill.version.length > 128) return null;
    if (
      document.references.some(
        (reference) =>
          reference.uploadState !== "ready" ||
          reference.pending ||
          (!reference.uploadedUrl && reference.url.startsWith("blob:")),
      )
    )
      return null;
    if (input.moodboardId !== null && !guid(input.moodboardId)) return null;
    const overrides = agentGenerationOverridesSchema
      .optional()
      .safeParse(input.generationOverrides);
    if (!overrides.success) return null;
    const home = homeSubmissionSchema.optional().safeParse(input.homeSubmission);
    if (!home.success) return null;
    return {
      ...(home.data ? { homeSubmission: home.data } : {}),
      document,
      moodboardId: input.moodboardId,
      ...(overrides.data ? { generationOverrides: overrides.data } : {}),
    };
  } catch {
    return null;
  }
}

function read(owner: AgentAppendOwner): AgentAppendQueueState {
  const state = { ...empty(), owner };
  try {
    const raw = localStorage.getItem(key(owner));
    if (!raw || raw.length > 2_000_000) return state;
    const saved = JSON.parse(raw);
    if (
      saved.version !== 1 ||
      !sameAppendOwner(saved.owner, owner) ||
      !Array.isArray(saved.items) ||
      saved.items.length > 3 ||
      !Array.isArray(saved.pendingSteers) ||
      saved.pendingSteers.length > 20
    )
      return state;
    const parseItem = (item: Omit<AgentAppendQueueItem, "status">) => {
      const snapshot = normalizeAppendSnapshot(item.snapshot);
      if (
        !guid(item.id) ||
        !guid(item.clientSubmissionId) ||
        !snapshot ||
        !Number.isFinite(Date.parse(item.createdAt))
      )
        throw new Error("Invalid queue item");
      return {
        id: item.id,
        clientSubmissionId: item.clientSubmissionId,
        snapshot,
        createdAt: item.createdAt,
        status: "queued" as const,
      };
    };
    state.items = saved.items.map((item: AgentAppendQueueItem) => ({
      ...parseItem(item),
      status: item.status === "queued" ? "queued" : "uncertain",
    }));
    state.pendingSteers = saved.pendingSteers.map((item: AgentAppendSteer) => {
      if (
        !guid(item.runId) ||
        !["sending", "uncertain", "accepted", "applied"].includes(item.status)
      )
        throw new Error("Invalid steering receipt");
      return {
        ...parseItem(item),
        runId: item.runId,
        status: item.status === "sending" ? "uncertain" : item.status,
        ...(guid(item.inputId) ? { inputId: item.inputId } : {}),
        ...(guid(item.userMessageId) ? { userMessageId: item.userMessageId } : {}),
        terminal: item.terminal === true,
        requeueable: item.requeueable === true,
      };
    });
    state.activeSubmission = saved.activeSubmission
      ? {
          ...parseItem(saved.activeSubmission),
          status: "uncertain",
          ...(guid(saved.activeSubmission.runId) ? { runId: saved.activeSubmission.runId } : {}),
          accepted: saved.activeSubmission.accepted === true,
        }
      : null;
    if (state.activeSubmission && !state.activeSubmission.accepted) {
      if (state.items.length >= 3) return { ...empty(), owner };
      state.items.unshift({ ...state.activeSubmission, status: "uncertain" });
      state.activeSubmission = null;
    }
    if (state.items.length || state.pendingSteers.length || state.activeSubmission)
      state.pauseReason = "reloaded";
  } catch {
    return { ...empty(), owner };
  }
  return state;
}

function persist(state: AgentAppendQueueState) {
  if (!state.owner) return;
  try {
    localStorage.setItem(key(state.owner), JSON.stringify({ version: 1, ...state }));
  } catch {
    /* In-memory snapshots still protect typing. */
  }
}

export function updateAppendQueue(
  owner: AgentAppendOwner,
  update: (state: AgentAppendQueueState) => AgentAppendQueueState,
): boolean {
  const state = useAgentAppendQueue.getState();
  if (!sameAppendOwner(state.owner, owner)) return false;
  const next = update(state);
  persist(next);
  useAgentAppendQueue.setState(next, true);
  return true;
}

export function hydrateAppendQueue(owner: AgentAppendOwner | null) {
  const current = useAgentAppendQueue.getState();
  if (sameAppendOwner(current.owner, owner)) return;
  if (current.owner)
    persist({
      ...current,
      pauseReason: "switched",
      items: current.items.map((item) =>
        item.status === "sending" ? { ...item, status: "uncertain" } : item,
      ),
    });
  useAgentAppendQueue.setState(owner ? read(owner) : empty(), true);
}

export function createAppendItem(snapshot: AgentAppendSnapshot): AgentAppendQueueItem {
  return {
    id: crypto.randomUUID(),
    clientSubmissionId: snapshot.homeSubmission?.clientSubmissionId ?? crypto.randomUUID(),
    snapshot,
    createdAt: new Date().toISOString(),
    status: "queued",
  };
}

export function enqueueAppendSnapshot(
  owner: AgentAppendOwner,
  snapshot: AgentAppendSnapshot,
): AgentAppendQueueItem | null {
  const normalized = normalizeAppendSnapshot(snapshot);
  if (!normalized) return null;
  const state = useAgentAppendQueue.getState();
  if (
    !sameAppendOwner(state.owner, owner) ||
    state.items.length + (state.activeSubmission && !state.activeSubmission.accepted ? 1 : 0) >= 3
  )
    return null;
  if (
    state.items.some(
      (item) => appendSnapshotFingerprint(item.snapshot) === appendSnapshotFingerprint(normalized),
    )
  )
    return null;
  const item = createAppendItem(normalized);
  updateAppendQueue(owner, (current) => ({ ...current, items: [...current.items, item] }));
  return item;
}

export function editAppendItem(
  owner: AgentAppendOwner,
  id: string,
  document: SerializedComposerDocument,
): boolean {
  const item = useAgentAppendQueue.getState().items.find((entry) => entry.id === id);
  if (item?.status !== "queued") return false;
  const snapshot = normalizeAppendSnapshot({
    ...item.snapshot,
    document,
    homeSubmission: undefined,
  });
  if (!snapshot) return false;
  const atoms = (doc: SerializedComposerDocument) =>
    JSON.stringify(doc.content.filter((segment) => segment.type !== "text"));
  if (
    atoms(item.snapshot.document) !== atoms(snapshot.document) ||
    JSON.stringify(item.snapshot.document.skill) !== JSON.stringify(snapshot.document.skill)
  )
    return false;
  if (
    useAgentAppendQueue
      .getState()
      .items.some(
        (entry) =>
          entry.id !== id &&
          appendSnapshotFingerprint(entry.snapshot) === appendSnapshotFingerprint(snapshot),
      )
  )
    return false;
  return updateAppendQueue(owner, (state) => ({
    ...state,
    items: state.items.map((entry) =>
      entry.id === id ? { ...entry, snapshot, clientSubmissionId: crypto.randomUUID() } : entry,
    ),
  }));
}

export function applyAppendSteeringReceipt(
  projectId: string,
  runId: string,
  receipt: Pick<AgentSteeringApplied, "clientSubmissionId" | "inputId" | "userMessageId">,
) {
  const state = useAgentAppendQueue.getState();
  if (!state.owner || state.owner.projectId !== projectId) return;
  updateAppendQueue(state.owner, (current) => ({
    ...current,
    pendingSteers: current.pendingSteers.map((item) =>
      item.runId === runId && item.clientSubmissionId === receipt.clientSubmissionId
        ? {
            ...item,
            status: "applied",
            inputId: receipt.inputId,
            userMessageId: receipt.userMessageId,
          }
        : item,
    ),
  }));
}
