import { ImageIcon, PaletteIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { OwnerReviewControls } from "@/components/review/owner-review-controls";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import { env } from "@/env";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";
import { type LeftResourcePanel, useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { CanvasAgentLauncher } from "./canvas-agent-launcher";
import { CanvasPageTabs } from "./canvas-page-tabs";
import { CanvasProjectMenu, type CanvasProjectMenuProps } from "./canvas-project-menu";
import { PublishModal } from "./publish-modal";

interface CanvasTopBarProps extends CanvasProjectMenuProps {
  projectId: string;
  selfHostMode?: boolean;
}

function ResourceToggle({
  panel,
  label,
  icon: Icon,
}: {
  panel: LeftResourcePanel;
  label: string;
  icon: typeof ImageIcon;
}) {
  const active = useCanvasRailStore((state) => state.leftDrawer === panel);
  const toggleLeftDrawer = useCanvasRailStore((state) => state.toggleLeftDrawer);
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={() => toggleLeftDrawer(panel)}
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring",
        active
          ? "bg-accent text-foreground"
          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      <span className="max-lg:hidden">{label}</span>
    </button>
  );
}

/**
 * Canvas chrome over the top edge. Left: project menu (unless a left-docked Agent panel hosts
 * it), the Reference / Assets drawer toggles and page tabs, all shifted past a left Agent dock
 * and an open resource drawer. Right: review and share controls, shifted past the right
 * drawer and a right-docked Agent.
 */
export function CanvasTopBar({
  projectId,
  selfHostMode = env.VITE_SELF_HOST_MODE,
  ...menuProps
}: CanvasTopBarProps) {
  const { t } = useTranslation("canvas");
  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const isAgentPanelOpen = useAgentStore((s) => s.isOpen);
  const agentPanelSide = useAgentStore((s) => s.agentPanelSide);
  const showProjectMenu = !isAgentPanelOpen || agentPanelSide === "right";

  return (
    <>
      <OverlayLayer.Provider value={300}>
        <div
          data-canvas-top-bar
          className={cn(
            "pointer-events-none fixed top-3 z-300 flex min-w-0 max-w-[60vw] items-center gap-2 transition-[left] duration-200 ease-out sm:top-6",
            "left-[calc(var(--agent-dock-inset,0px)+var(--left-resource-inset,0px)+12px)]",
            isAgentPanelOpen && "max-md:hidden",
          )}
        >
          {showProjectMenu ? (
            <div className="pointer-events-auto flex min-w-0 shrink items-center">
              <CanvasProjectMenu {...menuProps} />
            </div>
          ) : null}
          <div className="pointer-events-auto flex h-9 shrink-0 items-center gap-0.5 rounded-full border border-border/80 bg-popover/75 px-1 backdrop-blur-md">
            <ResourceToggle
              panel="reference"
              label={t("workspaceDrawers.resources.reference")}
              icon={ImageIcon}
            />
            <ResourceToggle
              panel="assets"
              label={t("workspaceDrawers.resources.assets")}
              icon={PaletteIcon}
            />
          </div>
          <div className="pointer-events-auto min-w-0 max-md:hidden">
            <CanvasPageTabs />
          </div>
        </div>
        <div
          data-canvas-top-bar-actions
          className={cn(
            "pointer-events-none fixed top-3 z-300 flex items-center transition-[right] duration-200 ease-out sm:top-6",
            "right-[calc(var(--right-drawer-inset,0px)+var(--agent-right-dock-inset,0px)+12px)]",
            "sm:right-[calc(var(--right-drawer-inset,0px)+var(--agent-right-dock-inset,0px)+24px)]",
            isAgentPanelOpen && "max-md:hidden",
          )}
        >
          <div className="pointer-events-auto flex shrink-0 items-center gap-2">
            <OwnerReviewControls
              projectId={projectId}
              onPublishToExplore={selfHostMode ? undefined : () => setIsPublishOpen(true)}
            />
          </div>
        </div>
      </OverlayLayer.Provider>
      {isAgentPanelOpen ? null : <CanvasAgentLauncher />}
      {selfHostMode ? null : (
        <PublishModal projectId={projectId} open={isPublishOpen} onOpenChange={setIsPublishOpen} />
      )}
    </>
  );
}
