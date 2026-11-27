import { useState } from "react";
import { useTranslation } from "react-i18next";
import { OwnerReviewControls } from "@/components/review/owner-review-controls";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";
import { AgentIcon } from "./agent-icon";
import { CanvasProjectMenu, type CanvasProjectMenuProps } from "./canvas-project-menu";
import { PublishModal } from "./publish-modal";

interface CanvasTopBarProps extends CanvasProjectMenuProps {
  projectId: string;
}

function OpenAgentButton() {
  const { t } = useTranslation("canvas");
  const openPanel = useAgentStore((state) => state.openPanel);
  return (
    <button
      type="button"
      onClick={openPanel}
      aria-label={t("chat.openAssistant")}
      title={t("chat.openAssistant")}
      className="ml-0.5 flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-accent/70 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
    >
      <AgentIcon className="h-4 w-4" />
      <span className="max-sm:hidden">{t("chat.assistantName")}</span>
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
              <CanvasProjectMenu {...menuProps} trailing={<OpenAgentButton />} />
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
      <PublishModal projectId={projectId} open={isPublishOpen} onOpenChange={setIsPublishOpen} />
    </>
  );
}
