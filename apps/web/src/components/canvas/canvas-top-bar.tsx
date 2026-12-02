import { useState } from "react";
import { OwnerReviewControls } from "@/components/review/owner-review-controls";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";
import { CanvasAgentLauncher } from "./canvas-agent-launcher";
import { CanvasProjectMenu, type CanvasProjectMenuProps } from "./canvas-project-menu";
import { PublishModal } from "./publish-modal";

interface CanvasTopBarProps extends CanvasProjectMenuProps {
  projectId: string;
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
      {isAgentPanelOpen ? null : <CanvasAgentLauncher />}
      <PublishModal projectId={projectId} open={isPublishOpen} onOpenChange={setIsPublishOpen} />
    </>
  );
}
