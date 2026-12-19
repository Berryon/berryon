import type { VideoModelConfig } from "@repo/shared";
import { useEffect } from "react";
import { clampVideoParamsForModel } from "@/lib/generation-params";
import { usePricingTariffVersion } from "@/lib/pricing-tariffs-client";
import { isVideoModelIdAvailable, refreshVideoModelConfig } from "@/lib/video-model-catalog";
import type { AgentState } from "./agent-store-types";
import { useAgentStore } from "./use-agent-store";

function sameVideoModelConfig(left: VideoModelConfig, right: VideoModelConfig): boolean {
  return left === right || JSON.stringify(left) === JSON.stringify(right);
}

export function useAgentVideoModelCatalogSync(): void {
  const version = usePricingTariffVersion();
  // biome-ignore lint/correctness/useExhaustiveDependencies: version drives catalog refresh
  useEffect(() => {
    const state = useAgentStore.getState();
    const patch: Partial<AgentState> = {};

    const freshDirect = refreshVideoModelConfig(state.directVideoModel);
    if (!sameVideoModelConfig(freshDirect, state.directVideoModel)) {
      patch.directVideoModel = freshDirect;
    }
    if (isVideoModelIdAvailable(freshDirect.id)) {
      const clamped = clampVideoParamsForModel(freshDirect, {
        videoAspectRatio: state.directVideoAspectRatio,
        videoInputMode: state.directVideoInputMode,
        videoDuration: state.directVideoDuration,
        videoResolution: state.directVideoResolution,
      });
      if (clamped.videoAspectRatio !== state.directVideoAspectRatio) {
        patch.directVideoAspectRatio = clamped.videoAspectRatio;
      }
      if (clamped.videoDuration !== state.directVideoDuration) {
        patch.directVideoDuration = clamped.videoDuration;
      }
      if (clamped.videoResolution !== state.directVideoResolution) {
        patch.directVideoResolution = clamped.videoResolution;
      }
      if (
        state.directVideoInputMode !== undefined &&
        clamped.videoInputMode !== state.directVideoInputMode
      ) {
        patch.directVideoInputMode = clamped.videoInputMode;
      }
    }

    const freshChat = refreshVideoModelConfig(state.chatVideoModel);
    if (!sameVideoModelConfig(freshChat, state.chatVideoModel)) {
      patch.chatVideoModel = freshChat;
    }
    let chatListChanged = false;
    const freshChatList = state.chatVideoModels.map((model) => {
      const fresh = refreshVideoModelConfig(model);
      if (!sameVideoModelConfig(fresh, model)) chatListChanged = true;
      return fresh;
    });
    if (chatListChanged) patch.chatVideoModels = freshChatList;

    if (Object.keys(patch).length > 0) useAgentStore.setState(patch);
  }, [version]);
}
