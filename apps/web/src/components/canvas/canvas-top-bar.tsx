import { ImageIcon, PaletteIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { OwnerReviewControls } from "@/components/review/owner-review-controls";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import { env } from "@/env";
import { useAgentStore } from "@/stores/use-agent-store";
import { type LeftResourcePanel, useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { CanvasAgentLauncher } from "./canvas-agent-launcher";
import { CanvasPageTabs } from "./canvas-page-tabs";
import { CanvasProjectMenu, type CanvasProjectMenuProps } from "./canvas-project-menu";
import { TopBarEnd, TopBarPill, TopBarStart, TopBarToggle } from "./canvas-top-bar-parts";
import { PublishModal } from "./publish-modal";

interface CanvasTopBarProps extends CanvasProjectMenuProps {
  projectId: string;
  selfHostMode?: boolean;
}

function ResourceToggle({
  panel,
  label,
  icon,
}: {
  panel: LeftResourcePanel;
  label: string;
  icon: typeof ImageIcon;
}) {
  const active = useCanvasRailStore((state) => state.leftDrawer === panel);
  const toggleLeftDrawer = useCanvasRailStore((state) => state.toggleLeftDrawer);
  return (
    <TopBarToggle
      label={label}
      icon={icon}
      active={active}
      onClick={() => toggleLeftDrawer(panel)}
    />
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
        <TopBarStart hiddenOnPhone={isAgentPanelOpen}>
          {showProjectMenu ? (
            <div className="pointer-events-auto flex min-w-0 shrink items-center">
              <CanvasProjectMenu {...menuProps} />
            </div>
          ) : null}
          <TopBarPill>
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
          </TopBarPill>
          <div className="pointer-events-auto min-w-0 max-md:hidden">
            <CanvasPageTabs />
          </div>
        </TopBarStart>
        <TopBarEnd hiddenOnPhone={isAgentPanelOpen}>
          <OwnerReviewControls
            projectId={projectId}
            onPublishToExplore={selfHostMode ? undefined : () => setIsPublishOpen(true)}
          />
        </TopBarEnd>
      </OverlayLayer.Provider>
      {isAgentPanelOpen ? null : <CanvasAgentLauncher />}
      {selfHostMode ? null : (
        <PublishModal projectId={projectId} open={isPublishOpen} onOpenChange={setIsPublishOpen} />
      )}
    </>
  );
}
