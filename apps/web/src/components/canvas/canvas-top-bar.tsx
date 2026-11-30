import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BetaBadge } from "@/components/common/beta-badge";
import { OwnerReviewControls } from "@/components/review/owner-review-controls";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";
import { AgentIcon } from "./agent-icon";
import { CanvasProjectMenu, type CanvasProjectMenuProps } from "./canvas-project-menu";
import { PublishModal } from "./publish-modal";

interface CanvasTopBarProps extends CanvasProjectMenuProps {
  projectId: string;
}

/**
 * The collapsed Agent entry. It stays on the left side where the Agent panel docks—directly
 * beneath the project menu on desktop and above the bottom toolbar on mobile—so opening and
 * closing the panel stay spatially continuous without colliding with the minimap or tool rail.
 */
function AgentPanelEntry() {
  const { t } = useTranslation("canvas");
  const openPanel = useAgentStore((state) => state.openPanel);
  return (
    <button
      type="button"
      onClick={openPanel}
      aria-label={t("chat.openAssistant")}
      title={t("chat.openAssistant")}
      className="group pointer-events-auto fixed bottom-36 left-4 z-200 flex h-12 items-center gap-2.5 rounded-full border border-border/70 bg-popover/95 pr-4 pl-2 text-foreground shadow-[0_12px_32px_-12px_rgba(0,0,0,0.55)] backdrop-blur-md transition-all hover:border-border hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98] sm:top-[76px] sm:bottom-auto sm:left-6"
    >
      <span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <AgentIcon className="h-5 w-5" />
      </span>
      <span className="text-sm font-medium">{t("chat.assistantName")}</span>
      <BetaBadge label={t("chat.betaLabel")} />
    </button>
  );
}

/**
 * Canvas chrome over the top edge. With the Agent panel open the project menu lives in the
 * panel header, so only collaboration controls stay here; with it closed the project menu
 * floats top-left with a button that reopens the Agent.
 */
export function CanvasTopBar({ projectId, ...menuProps }: CanvasTopBarProps) {
  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const isAgentPanelOpen = useAgentStore((s) => s.isOpen);

  return (
    <>
      <div
        data-canvas-top-bar
        className={cn(
          "pointer-events-none fixed top-3 right-3 left-3 z-300 sm:top-6 sm:right-6 sm:left-6",
          isAgentPanelOpen && "max-md:hidden",
        )}
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 lg:gap-4">
          {isAgentPanelOpen ? null : (
            <div className="pointer-events-auto flex min-w-0 shrink items-center">
              <CanvasProjectMenu {...menuProps} />
            </div>
          )}
          <div className="pointer-events-auto ml-auto flex shrink-0 items-center gap-2">
            <OwnerReviewControls
              projectId={projectId}
              onPublishToExplore={() => setIsPublishOpen(true)}
            />
          </div>
        </div>
      </div>
      {isAgentPanelOpen ? null : <AgentPanelEntry />}
      <PublishModal projectId={projectId} open={isPublishOpen} onOpenChange={setIsPublishOpen} />
    </>
  );
}
