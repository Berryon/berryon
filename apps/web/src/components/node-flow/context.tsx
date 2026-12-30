import type {
  AudioClipInput,
  FlowAgentOperation,
  NodeFlowDocument,
  NodeFlowGroupColor,
  NodeFlowImageDraft,
  NodeFlowMedia,
  NodeFlowNode,
  NodeFlowVideoEdit,
} from "@repo/shared";
import { createContext, useContext } from "react";
import type {
  ApplyFlowAgentOperationsOptions,
  ApplyFlowAgentOperationsResult,
} from "@/lib/node-flow-agent-plan";
import type { FlowImageToolRequest } from "@/lib/node-flow-image-operation";
import type { NodeFlowImagePreferencePatch } from "@/lib/node-flow-image-preferences";
import type { NodeFlowAutoLayoutMode } from "@/lib/node-flow-layout-types";
import type { NodeFlowResultPreviewSnapshot } from "@/lib/node-flow-result-preview";
import type { NodeFlowStackDropFeedback } from "@/lib/node-flow-stack-drag";
import type { NodeFlowAudioGenerationInput } from "./audio-node-panel";
import type { NodeFlowActivity } from "./node-flow-run-status";

export type SubmitMediaEdit<T = FlowImageToolRequest | NodeFlowVideoEdit> = (
  sourceId: string,
  title: string,
  request: T,
  signal: AbortSignal,
) => Promise<boolean>;

export interface NodeFlowUIContextValue {
  projectId?: string;
  document: NodeFlowDocument;
  disabled: boolean;
  busy: boolean;
  isNodeSubmitting?: (nodeId: string) => boolean;
  nodeActivity?: (nodeId: string) => NodeFlowActivity | null;
  previewDocument?: NodeFlowDocument;
  stepStartedAt?: (nodeId: string) => string | null;
  pollingError: string | null;
  imageDisplayZoom: number;
  onImageLoad: (
    nodeId: string,
    media: Pick<NodeFlowMedia, "id" | "url">,
    dimensions: { width: number; height: number },
  ) => boolean;
  onUpdateNode: (
    nodeId: string,
    update: Partial<Pick<NodeFlowNode, "title" | "draft" | "media" | "text" | "size">>,
  ) => boolean;
  onUpdateImageDraft: (nodeId: string, update: NodeFlowImagePreferencePatch) => void;
  onSelectImageModel: (nodeId: string, model: NodeFlowImageDraft["model"]) => void;
  getImageModelDraft: (
    model: NodeFlowImageDraft["model"],
    currentCount: NodeFlowNode["draft"]["count"],
  ) => { image: NodeFlowImageDraft; count: NodeFlowNode["draft"]["count"] } | null;
  onBranch: (sourceId: string, type: NodeFlowNode["type"]) => void;
  /** Opens the subject dialog prefilled with the current @ query (AS11 create-in-mention). */
  onOpenSubjectCreate?: (name: string) => void;
  onOpenCreateMenu: (
    point: { x: number; y: number },
    sourceIds: string[],
    direction: "input" | "output",
  ) => void;
  onUploadMedia: (nodeId: string) => void;
  onResizeNode: (
    nodeId: string,
    size: { width: number; height: number },
    position?: { x: number; y: number },
  ) => void;
  onLayoutNodes: (nodeIds: string[], mode: NodeFlowAutoLayoutMode, gap: number) => boolean;
  openPlaylistId?: string | null;
  onOpenPlaylist?: (playlistId: string) => void;
  onGroupSelection?: (ids: string[]) => boolean;
  /** Selects exactly one stack member through the editor's controlled selection (stack gallery click). */
  onSelectStackMember?: (nodeId: string) => void;
  /** Selects a specific node set through the editor's controlled selection (group header click). */
  onSelectNodes?: (nodeIds: readonly string[]) => void;
  onUngroupGroup?: (groupId: string) => boolean;
  onMoveGroupMembers?: (groupId: string, dx: number, dy: number) => boolean;
  onRenameGroup?: (groupId: string, title: string) => boolean;
  onRecolorGroup?: (groupId: string, color: NodeFlowGroupColor) => boolean;
  onSaveGroupTemplate?: (groupId: string) => void;
  onAddGroupMembers?: (groupId: string) => boolean;
  onRemoveGroupMembers?: (groupId: string) => boolean;
  onResizeGroup?: (groupId: string, scaleX: number, scaleY: number) => boolean;
  onStackSelection?: (ids: string[]) => boolean;
  onUnstack?: (stackId: string) => boolean;
  onToggleStackCollapsed?: (stackId: string) => boolean;
  onAddStackMembers?: (stackId: string) => boolean;
  onRemoveStackMembers?: (stackId: string) => boolean;
  onOpenGroupExecution?: (groupId: string) => void;
  /** Progress of every group run in flight (also while its dialog is closed), keyed by group id. */
  groupExecutionProgress?: Readonly<Record<string, { done: number; total: number }>>;
  /** OR10 live drag feedback: target stack under the pointer and whether the drop is accepted. */
  stackDropFeedback?: NodeFlowStackDropFeedback | null;
  onChooseAsset: (nodeId: string) => void;
  onDuplicate: (nodeId: string) => void;
  onComment?: (nodeId: string) => void;
  onDelete: (nodeId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
  referencePickTarget: string | null;
  onPickReference: (nodeId: string) => void;
  onReorderReferences: (nodeId: string, activeEdgeId: string, overEdgeId: string) => void;
  onUncommittedDraftChange: (dirty: boolean) => void;
  onImageEdit?: SubmitMediaEdit<FlowImageToolRequest>;
  onVideoEdit?: SubmitMediaEdit<NodeFlowVideoEdit>;
  onRetryImageEdit?: (nodeId: string, runId: string) => void;
  onRun: (nodeId: string, approvedMicroUsd?: number) => void;
  onCancel: (nodeId: string) => void;
  onCaptureFrame?: (nodeId: string, time: number) => void;
  /** D05: opens the trim/smart-cut dialog for a video node (host mounts the dialog). */
  onTrimVideo?: (nodeId: string) => void;
  /** D06: generate TTS audio for an audio node (host owns generation + subtitle node). */
  getRunningAudioClip?: (id: string) => AudioClipInput | undefined;
  onGenerateAudio?: (nodeId: string, input: NodeFlowAudioGenerationInput) => Promise<void> | void;
  /** D06: opens the audio upload flow for an audio node. */
  onUploadAudio?: (nodeId: string) => void;
  onSaveResult: (mediaId: string) => void;
  onSaveNodes: (nodeIds: string[]) => void;
  openResultsNodeId: string | null;
  onOpenResults: (nodeId: string | null) => void;
  onSelectResult: (nodeId: string, runId: string, mediaId: string) => boolean;
  onApplyResult: (nodeId: string, runId: string, mediaId: string) => boolean;
  onPreviewResult: (
    nodeId: string,
    runId: string,
    mediaId: string,
    dimensions?: { width: number; height: number },
  ) => boolean;
  onRestoreResultPreview: (nodeId: string, snapshot: NodeFlowResultPreviewSnapshot) => boolean;
  onApplyFlowOperations?: (
    operations: readonly FlowAgentOperation[],
    options?: ApplyFlowAgentOperationsOptions,
  ) => ApplyFlowAgentOperationsResult | null;
}

const NodeFlowUIContext = createContext<NodeFlowUIContextValue | null>(null);
export const NodeFlowUIProvider = NodeFlowUIContext.Provider;

/** For surfaces that also render (and are tested) outside a node canvas. */
export function useOptionalNodeFlowUI() {
  return useContext(NodeFlowUIContext);
}

export function useNodeFlowUI() {
  const value = useContext(NodeFlowUIContext);
  if (!value) throw new Error("NodeFlowUIProvider is required");
  return value;
}
