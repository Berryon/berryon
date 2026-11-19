import * as Popover from "@radix-ui/react-popover";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { NodeFlowHelpMenu } from "./help-menu";
import { FlowIcon, type FlowIconName } from "./reference-icons";
import { FlowTooltip } from "./reference-tooltip";
import { NodeFlowSaveStatus } from "./save-status";
import { NodeFlowShortcuts } from "./shortcuts";
import { NodeFlowWorkbenchTitle } from "./workbench-title";
import type { WorkbenchTitleSaveOutcome } from "./workbench-title-draft";
import "./workbench.css";

const hoverIconSizes: Partial<
  Record<FlowIconName, { width: number; height: number; color?: string }>
> = {
  "minimap-hover": { width: 16, height: 15.1094 },
  "snap-grid-active": { width: 18, height: 18, color: "#fff" },
  "viewport-reset-hover": { width: 22, height: 22 },
};

export interface NodeFlowWorkbenchProps {
  title: string;
  onTitleChange: (title: string) => boolean;
  titleSaving?: boolean;
  persistFailed?: boolean;
  onRetryPersist?: () => void;
  titleSaveOutcome: WorkbenchTitleSaveOutcome | null;
  disabled?: boolean;
  onBack: () => void;
  onNew: () => void;
  projectId: string;
  projects?: { id: string; name: string; thumbnailUrl?: string | null }[];
  onSwitch?: (id: string) => void;
  onOpenAdd: (point: { x: number; y: number }) => void;
  onAddNode: (type: "image" | "video") => void;
  onAddMenuMouseLeave?: () => void;
  onUpload: () => void;
  onOpenAssets: () => void;
  assetsOpen?: boolean;
  onOpenSearch?: () => void;
  searchOpen?: boolean;
  onOpenHistory?: () => void;
  historyOpen?: boolean;
  onOpenTemplates?: () => void;
  templatesOpen?: boolean;
  credits?: number;
  userInitial?: string;
  addMenuOpen?: boolean;
  snapToGrid: boolean;
  onToggleSnap: () => void;
  showEdges: boolean;
  onToggleEdges: () => void;
  showMinimap: boolean;
  onToggleMinimap: () => void;
  onFit: () => void;
  onZoom: (zoom: number) => void;
  zoom: number;
  empty?: boolean;
}

export function NodeFlowWorkbench(props: NodeFlowWorkbenchProps) {
  const { t } = useTranslation("nodeFlow");
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);
  const zoomPercent = Math.max(0, Math.min(1, (props.zoom - 0.15) / 1.85));
  const projects: NonNullable<NodeFlowWorkbenchProps["projects"]> = props.projects ?? [
    { id: props.projectId, name: props.title },
  ];
  const iconButton = (
    icon: FlowIconName,
    label: string,
    action?: () => void,
    active?: boolean,
    size?: number,
    hoverIcon?: FlowIconName,
  ) => (
    <FlowTooltip
      label={t(`workbench.${label}`)}
      side={hoverIcon || icon === "edge-visibility" ? "top" : "right"}
    >
      <button
        type="button"
        className={`nf-workbench-icon${hoverIcon || icon === "edge-visibility" ? " nf-workbench-layered" : ""}`}
        aria-label={t(`workbench.${label}`)}
        aria-disabled={!action}
        aria-pressed={active}
        onClick={action}
        disabled={props.disabled && !!action}
      >
        <FlowIcon
          className="nf-workbench-idle-icon"
          name={icon}
          style={{
            width: size,
            height: size,
            position: icon === "edge-visibility" ? "relative" : undefined,
            zIndex: icon === "edge-visibility" ? 10 : undefined,
          }}
        />
        {(hoverIcon || icon === "edge-visibility") && (
          <span className="nf-workbench-hover-surface" />
        )}
        {hoverIcon && (
          <FlowIcon
            className="nf-workbench-hover-icon"
            name={hoverIcon}
            style={hoverIconSizes[hoverIcon]}
          />
        )}
      </button>
    </FlowTooltip>
  );
  return (
    <div className="nf-workbench nodrag nowheel" ref={setPortalContainer}>
      <div className="nf-workbench-header">
        <button
          type="button"
          className="nf-workbench-brand"
          aria-label={t("backToProjects")}
          disabled={props.titleSaving}
          onClick={props.onBack}
        >
          <CdnImage src="/assets/node-flow/app-logo.webp" width={24} height={24} alt="" />
        </button>
        <span className="nf-workbench-header-divider" />
        <NodeFlowWorkbenchTitle
          title={props.title}
          projectId={props.projectId}
          disabled={props.disabled || props.titleSaving}
          onCommit={props.onTitleChange}
          outcome={props.titleSaveOutcome}
        />
        <Popover.Root
          open={switcherOpen}
          onOpenChange={(open) => {
            setSwitcherOpen(open);
            if (open) setQuery("");
          }}
        >
          <Popover.Trigger
            className="nf-workbench-switch"
            aria-label={t("workbench.switchCanvas")}
            disabled={props.titleSaving}
          >
            <FlowIcon name="canvas-switch" />
          </Popover.Trigger>
          {/* Register last: Popper retains the Trigger's temporary anchor when it unmounts. */}
          <Popover.Anchor className="nf-workbench-project-anchor" />
          {portalContainer && (
            <Popover.Portal container={portalContainer}>
              <Popover.Content
                className="nf-menu nf-workbench-projects"
                sideOffset={2}
                align="start"
                collisionPadding={8}
              >
                <label className="nf-workbench-search">
                  <FlowIcon name="node-search" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t("workbench.searchCanvas")}
                    aria-label={t("workbench.searchCanvas")}
                  />
                </label>
                <div className="nf-workbench-project-list">
                  {projects
                    .filter((project) =>
                      project.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
                    )
                    .map((project) => (
                      <button
                        type="button"
                        key={project.id}
                        className="nf-workbench-project"
                        aria-current={project.id === props.projectId ? "page" : undefined}
                        onClick={() => {
                          if (project.id !== props.projectId) props.onSwitch?.(project.id);
                          setSwitcherOpen(false);
                        }}
                      >
                        <span className="nf-workbench-project-thumbnail">
                          <CdnImage
                            src={
                              project.thumbnailUrl || "/assets/node-flow/source-empty-project.svg"
                            }
                            alt=""
                          />
                        </span>
                        <span>{project.name}</span>
                        {project.id === props.projectId && <span aria-hidden="true">✓</span>}
                      </button>
                    ))}
                </div>
                <div className="nf-workbench-project-footer">
                  <button
                    type="button"
                    disabled={props.disabled}
                    onClick={() => {
                      setSwitcherOpen(false);
                      props.onNew();
                    }}
                  >
                    <FlowIcon name="add" />
                    {t("workbench.newCanvas")}
                  </button>
                </div>
              </Popover.Content>
            </Popover.Portal>
          )}
        </Popover.Root>
        <NodeFlowSaveStatus
          failed={!!props.persistFailed}
          onRetry={props.onRetryPersist}
          portalContainer={portalContainer}
        />
      </div>
      <div className="nf-workbench-rail" style={props.assetsOpen ? { display: "none" } : undefined}>
        <button
          type="button"
          className="nf-workbench-add"
          data-open={props.addMenuOpen || undefined}
          aria-label={t("addNode")}
          aria-expanded={props.addMenuOpen}
          disabled={props.disabled}
          onMouseEnter={(event) => {
            if (props.disabled) return;
            const rect = event.currentTarget.getBoundingClientRect();
            props.onOpenAdd({ x: rect.right + 14, y: rect.top });
          }}
          onMouseLeave={props.onAddMenuMouseLeave}
          onClick={(event) => {
            event.preventDefault();
            if (event.detail !== 0) return;
            const rect = event.currentTarget.getBoundingClientRect();
            props.onOpenAdd({ x: rect.right + 14, y: rect.top });
          }}
        >
          <FlowIcon name="add" />
          <span className="nf-workbench-dot" />
        </button>
        <div className="nf-workbench-rail-items">
          {iconButton("node-search", "search", props.onOpenSearch, props.searchOpen)}
          {iconButton("asset-library", "assets", props.onOpenAssets)}
          {iconButton("templates", "templates", props.onOpenTemplates, props.templatesOpen)}
          {iconButton("conversation", "comments")}
          {iconButton("history", "history", props.onOpenHistory, props.historyOpen)}
        </div>
        <span className="nf-workbench-rail-divider" />
        <button
          type="button"
          className="nf-workbench-avatar"
          aria-label={t("workbench.account")}
          aria-disabled="true"
          title={t("workbench.unavailable")}
          disabled
        >
          <span>{props.userInitial ?? ""}</span>
        </button>
      </div>
      <div className="nf-workbench-bottom">
        <div className="nf-workbench-viewport">
          <span className="nf-workbench-viewport-inset" aria-hidden="true" />
          {iconButton(
            "minimap-idle",
            "minimap",
            props.onToggleMinimap,
            props.showMinimap,
            20,
            "minimap-hover",
          )}
          {iconButton(
            "edge-visibility",
            props.showEdges ? "hideEdges" : "showEdges",
            props.onToggleEdges,
            undefined,
            19,
          )}
          {iconButton(
            "snap-grid-idle",
            "snap",
            props.onToggleSnap,
            props.snapToGrid,
            20,
            "snap-grid-active",
          )}
          {iconButton(
            "viewport-reset-idle",
            "fit",
            props.onFit,
            undefined,
            20,
            "viewport-reset-hover",
          )}
          <div className="nf-workbench-zoom">
            <span className="nf-workbench-zoom-track" aria-hidden="true">
              <span style={{ right: `${100 - zoomPercent * 100}%` }} />
            </span>
            <span
              className="nf-workbench-zoom-thumb"
              aria-hidden="true"
              style={{ left: `calc(${zoomPercent * 100}% + ${8 - 16 * zoomPercent}px)` }}
            >
              <span />
            </span>
            <input
              className="nf-workbench-zoom-input"
              type="range"
              min={0.15}
              max={2}
              step={0.01}
              value={props.zoom}
              onChange={(event) => props.onZoom(Number(event.target.value))}
              aria-label={t("workbench.zoom")}
            />
          </div>
        </div>
        <NodeFlowHelpMenu
          portalContainer={portalContainer}
          onShortcuts={() => setShortcutsOpen(true)}
        />
      </div>
      <div className="nf-workbench-top-actions">
        <FlowTooltip
          label={t("workbench.connectAgent")}
          side="bottom"
          sideOffset={4}
          delayDuration={200}
          contentClassName="nf-workbench-mcp-tooltip"
        >
          <span className="nf-workbench-mcp-badge">
            <button
              type="button"
              className="nf-workbench-mcp"
              aria-label={t("workbench.connectAgent")}
              aria-disabled="true"
              title={t("workbench.unavailable")}
              disabled
            >
              <FlowIcon name="top-plug" />
            </button>
            <span className="nf-workbench-mcp-dot" aria-hidden="true" />
          </span>
        </FlowTooltip>
        <button
          type="button"
          className="nf-workbench-credits"
          aria-label={t("credits", { count: props.credits ?? 0 })}
          aria-disabled="true"
          title={t("workbench.unavailable")}
          disabled
        >
          <FlowIcon name="credits" />
          {props.credits ?? "—"}
        </button>
        <button
          type="button"
          className="nf-workbench-community"
          aria-disabled="true"
          title={t("workbench.unavailable")}
          disabled
        >
          <FlowIcon name="community" />
          {t("workbench.community")}
        </button>
        <button
          type="button"
          className="nf-workbench-share"
          aria-label={t("workbench.share")}
          aria-disabled="true"
          title={t("workbench.shareUnavailable")}
          disabled
        >
          <FlowIcon name="share" />
        </button>
      </div>
      <button
        type="button"
        className="nf-workbench-agent"
        aria-label={t("workbench.agent")}
        aria-disabled="true"
        title={t("workbench.agentUnavailable")}
        disabled
      >
        <CdnImage src="/assets/node-flow/source-agent-medium.webp" width={32} height={32} alt="" />
      </button>
      {props.empty && (
        <div className="nf-workbench-empty">
          <div className="nf-workbench-empty-heading">
            <span>
              <FlowIcon name="empty-doubleclick" />
              {t("workbench.doubleclick")}
            </span>
            {t("workbench.emptyHint")}
          </div>
          <div className="nf-workbench-empty-actions">
            {(
              [
                ["node-image", "addImage", () => props.onAddNode("image")],
                ["node-video", "addVideo", () => props.onAddNode("video")],
                ["empty-template", "workbench.templates", props.onOpenTemplates],
              ] as const
            ).map(([icon, key, action]) => (
              <button
                type="button"
                key={key}
                className="text-foreground disabled:opacity-50"
                disabled={props.disabled || !action}
                onClick={action}
              >
                <span className="nf-workbench-empty-icon">
                  <FlowIcon name={icon} />
                </span>
                {t(key)}
              </button>
            ))}
          </div>
        </div>
      )}
      {shortcutsOpen && <NodeFlowShortcuts onClose={() => setShortcutsOpen(false)} />}
    </div>
  );
}
