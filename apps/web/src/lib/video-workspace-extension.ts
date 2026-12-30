import type { FlowRunView, NodeFlowDocument } from "@repo/shared";
import type { ComponentType, ReactNode } from "react";

interface VideoWorkspaceExtension {
  Gallery?: ComponentType;
  summarizesRun?: (run: FlowRunView) => boolean;
  renderProgress?: (props: {
    document: NodeFlowDocument;
    runs: readonly FlowRunView[];
    onStop: (id: string) => Promise<void>;
    onPlay?: () => void;
  }) => ReactNode;
}

const modules = import.meta.env
  ? import.meta.glob<VideoWorkspaceExtension>("./video-workspace.local.tsx", { eager: true })
  : {};

export const videoWorkspaceExtension: VideoWorkspaceExtension =
  modules["./video-workspace.local.tsx"] ?? {};
