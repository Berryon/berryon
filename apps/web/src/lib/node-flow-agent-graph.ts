import type { EditFlowAction, FlowAgentGraph, NodeFlowDocument, NodeFlowNode } from "@repo/shared";
import { isNodeFlowNodeLocked } from "./node-flow";
import {
  type ApplyFlowAgentOperationsOptions,
  applyFlowAgentOperationsToDocument,
  countFlowAgentInputs,
} from "./node-flow-agent-plan";
import { encodeFlowAgentPrompt } from "./node-flow-agent-prompt";
import { readFlowAgentSettings } from "./node-flow-agent-settings";

const MAX_TEXT_LENGTH = 12_000;

function hash(value: string): string {
  let high = 0xdeadbeef;
  let low = 0x41c6ce57;
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    high = Math.imul(high ^ code, 2654435761);
    low = Math.imul(low ^ code, 1597334677);
  }
  high = Math.imul(high ^ (high >>> 16), 2246822507) ^ Math.imul(low ^ (low >>> 13), 3266489909);
  low = Math.imul(low ^ (low >>> 16), 2246822507) ^ Math.imul(high ^ (high >>> 13), 3266489909);
  return (4294967296 * (2097151 & low) + (high >>> 0)).toString(36);
}

export function getFlowAgentNodeRevision(node: NodeFlowNode): string {
  return hash(JSON.stringify([node.type, node.title, node.text, node.draft]));
}

export function snapshotFlowAgentGraph(
  document: NodeFlowDocument,
  selectedNodeIds: readonly string[],
  awaitingApproval: ReadonlySet<string> = new Set(),
): FlowAgentGraph {
  const ids = new Set(document.nodes.map((node) => node.id));
  return {
    nodes: document.nodes.map((node) => {
      const prompt = encodeFlowAgentPrompt(node.draft);
      return {
        id: node.id,
        type: node.type,
        ...(node.title && { title: node.title }),
        ...(node.text && { text: node.text.slice(0, MAX_TEXT_LENGTH) }),
        ...(prompt && { prompt }),
        settings: readFlowAgentSettings(
          node,
          countFlowAgentInputs(document.nodes, document.edges, node.id).images,
        ),
        ...(node.media && { mediaUrl: node.media.url.split(/[?#]/)[0] }),
        ...(isNodeFlowNodeLocked(document, node.id) && { running: true }),
        ...(awaitingApproval.has(node.id) && { awaitingApproval: true }),
        revision: getFlowAgentNodeRevision(node),
      };
    }),
    edges: document.edges.map(({ source, target }) => ({ source, target })),
    selectedNodeIds: selectedNodeIds.filter((id) => ids.has(id)),
  };
}

export function findChangedFlowAgentNodes(
  document: NodeFlowDocument,
  expectedRevisions: Readonly<Record<string, string>>,
): string | null {
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const changed = Object.entries(expectedRevisions).filter(([id, revision]) => {
    const node = nodes.get(id);
    return !node || getFlowAgentNodeRevision(node) !== revision;
  });
  if (changed.length === 0) return null;
  const titles = changed.map(([id]) => nodes.get(id)?.title || "a deleted node").join(", ");
  return `The user changed ${titles} after you read it.`.slice(0, 450);
}

export type FlowAgentEditOutcome =
  | { success: true; created: Record<string, string> }
  | { success: false; error: string };

export function commitFlowAgentEdit(
  commit: (update: (document: NodeFlowDocument) => NodeFlowDocument, group?: string) => boolean,
  action: Pick<EditFlowAction, "operations" | "expectedRevisions">,
  options: {
    group: string;
  } & Pick<ApplyFlowAgentOperationsOptions, "defaultTitle" | "newDraft">,
): FlowAgentEditOutcome {
  let outcome: FlowAgentEditOutcome = {
    success: false,
    error: "The canvas is read-only right now. Nothing changed.",
  };
  const committed = commit((document) => {
    const changed = findChangedFlowAgentNodes(document, action.expectedRevisions);
    if (changed) {
      outcome = { success: false, error: `${changed} Nothing was applied.` };
      return document;
    }
    try {
      const { document: next, result } = applyFlowAgentOperationsToDocument(
        document,
        action.operations,
        { defaultTitle: options.defaultTitle, newDraft: options.newDraft },
      );
      if (result.warnings.length > 0) {
        outcome = {
          success: false,
          error: `Nothing was applied. ${result.warnings.join(" ")}`.slice(0, 500),
        };
        return document;
      }
      outcome = { success: true, created: result.idMap };
      return next;
    } catch (error) {
      outcome = {
        success: false,
        error: `Nothing was applied. ${error instanceof Error ? error.message : "Invalid edit"}`,
      };
      return document;
    }
  }, options.group);
  if (committed || !outcome.success) return outcome;
  return { success: false, error: "The canvas rejected the edit. Nothing changed." };
}
