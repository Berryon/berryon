import * as Popover from "@radix-ui/react-popover";
import { formatBalanceUsd } from "@repo/shared";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { DialogTrigger } from "@/components/ui/dialog";
import { env } from "@/env";
import type { NodeFlowRailPanel } from "./chrome-state";
import { FlowIcon, type FlowIconName } from "./flow-icons";
import { FlowShareDialog } from "./flow-share-dialog";
import { isComposingKey } from "./ime-keyboard";
import { FlowTooltip } from "./reference-tooltip";
import { type NodeFlowSaveState, NodeFlowSaveStatus } from "./save-status";
import { NodeFlowShortcutsDialog } from "./shortcuts";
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

/** Rail order, icon and tooltip key for the docked left panels. */
const RAIL_PANELS: readonly {
  panel: Exclude<NodeFlowRailPanel, "add">;
  icon: FlowIconName;
  label: string;
}[] = [
  { panel: "search", icon: "node-search", label: "workbench.search" },
  { panel: "assets", icon: "asset-library", label: "workbench.assets" },
  { panel: "templates", icon: "templates", label: "workbench.templates" },
  { panel: "history", icon: "history", label: "workbench.history" },
];

export interface NodeFlowWorkbenchProps {
  title: string;
  onTitleChange: (title: string) => boolean;
  titleSaving?: boolean;
  /** Visible autosave state; `null` hides it (a save conflict shows its own banner). */
  saveState: NodeFlowSaveState | null;
  onRetrySave?: () => void;
  titleSaveOutcome: WorkbenchTitleSaveOutcome | null;
  disabled?: boolean;
  onBack: () => void;
  onNew: () => void;
  projectId: string;
  projects?: { id: string; name: string; thumbnailUrl?: string | null }[];
  onSwitch?: (id: string) => void;
  /** Admin only: opens the publish-as-template dialog from the project menu. */
  onPublishShowcase?: () => void;
  /** The docked left panel that is open, if any ("add" is the add-node menu). */
  leftPanel: NodeFlowRailPanel | "playlist" | null;
  onTogglePanel: (panel: Exclude<NodeFlowRailPanel, "add">) => void;
  /** Escape on an open panel's rail button closes it (a no-op if the panel already closed). */
  onClosePanel: (panel: Exclude<NodeFlowRailPanel, "add">) => void;
  /** Hovering the add button previews the add menu. */
  onOpenAdd: (point: { x: number; y: number }) => void;
  onToggleAdd: (point: { x: number; y: number }) => void;
  onAddMenuMouseLeave?: () => void;
  addMenuOpen?: boolean;
  onAddNode: (type: "image" | "video") => void;
  onOpenTemplates: () => void;
  /** Top-right tasks popover, rendered by the owner (it knows the runs and the queue) into the
   * workbench's portal container. */
  tasks?: (portalContainer: HTMLElement | null) => ReactNode;
  /** Balance in micro-USD; undefined hides the chip (self-host mode). */
  balanceMicroUsd?: number;
  onOpenBilling?: () => void;
  /** Opens the film drawer at its export section. */
  exportOpen: boolean;
  onExport: () => void;
  onOpenFlowAgent?: () => void;
  flowAgentOpen?: boolean;
  shortcutsOpen: boolean;
  onShortcutsOpenChange: (open: boolean) => void;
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
  const balanceRef = useRef<HTMLButtonElement>(null);
  const [billingOpen, setBillingOpen] = useState(false);
  // Settings is mounted by the app provider, outside this canvas. Its open-only API has no
  // DialogTrigger or close callback, so track the lifetime of the portal opened by this chip.
  useEffect(() => {
    if (!billingOpen) return;
    const trigger = balanceRef.current;
    let dialog: Element | null = null;
    const sync = () => {
      dialog ??= document.body.querySelector(':scope > [role="dialog"][data-state="open"]');
      if (!dialog || dialog.isConnected) return;
      setBillingOpen(false);
      if (document.activeElement === document.body) trigger?.focus({ preventScroll: true });
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true });
    sync();
    return () => observer.disconnect();
  }, [billingOpen]);
  const [query, setQuery] = useState("");
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);
  const zoomPercent = Math.max(0, Math.min(1, (props.zoom - 0.15) / 1.85));
  const projects: NonNullable<NodeFlowWorkbenchProps["projects"]> = props.projects ?? [
    { id: props.projectId, name: props.title },
  ];
  const filteredProjects = projects.filter((project) =>
    project.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  const viewportButton = (
    icon: FlowIconName,
    label: string,
    action: () => void,
    pressed?: boolean,
    size?: number,
    hoverIcon?: FlowIconName,
  ) => (
    <FlowTooltip label={label} side="top">
      <button
        type="button"
        className={`nf-workbench-icon${hoverIcon || icon === "edge-visibility" ? " nf-workbench-layered" : ""}`}
        aria-label={label}
        aria-pressed={pressed}
        onClick={action}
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
  // Escape on the rail button of an open panel closes that panel.
  const railKeyDown =
    (panel: Exclude<NodeFlowRailPanel, "add">) => (event: KeyboardEvent<HTMLButtonElement>) => {
      if (
        event.key !== "Escape" ||
        event.repeat ||
        event.defaultPrevented ||
        isComposingKey(event.nativeEvent)
      )
        return;
      if (props.leftPanel !== panel) return;
      event.preventDefault();
      props.onClosePanel(panel);
    };
  const addLabel = t("addNode");
  return (
    <div className="nf-workbench nodrag nowheel" ref={setPortalContainer}>
      <div className="nf-workbench-header">
        <FlowTooltip label={t("backToVideos")} side="bottom">
          <button
            type="button"
            className="nf-workbench-brand"
            aria-label={t("backToVideos")}
            disabled={props.titleSaving}
            onClick={props.onBack}
          >
            <CdnImage src="/assets/logo.webp" width={24} height={24} alt="" />
          </button>
        </FlowTooltip>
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
          <FlowTooltip label={t("workbench.switchCanvas")} side="bottom">
            <Popover.Trigger
              className="nf-workbench-switch"
              aria-label={t("workbench.switchCanvas")}
              disabled={props.titleSaving}
            >
              <FlowIcon name="canvas-switch" />
            </Popover.Trigger>
          </FlowTooltip>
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
                  {filteredProjects.length === 0 && (
                    <p className="nf-workbench-project-empty">{t("workbench.noCanvasMatch")}</p>
                  )}
                  {filteredProjects.map((project) => (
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
                          src={project.thumbnailUrl || "/assets/node-flow/source-empty-project.svg"}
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
                  {props.onPublishShowcase && (
                    <button
                      type="button"
                      disabled={props.disabled}
                      onClick={() => {
                        setSwitcherOpen(false);
                        props.onPublishShowcase?.();
                      }}
                    >
                      <FlowIcon name="templates" />
                      {t("showcase.publish.menuItem")}
                    </button>
                  )}
                </div>
              </Popover.Content>
            </Popover.Portal>
          )}
        </Popover.Root>
        <NodeFlowSaveStatus state={props.saveState} onRetry={props.onRetrySave} />
      </div>
      <nav className="nf-workbench-rail" aria-label={t("workbench.rail")}>
        <FlowTooltip label={addLabel} side="right" disabled={props.addMenuOpen}>
          <button
            type="button"
            className="nf-workbench-add"
            data-open={props.addMenuOpen || undefined}
            data-rail-panel="add"
            aria-label={addLabel}
            aria-haspopup="menu"
            aria-expanded={!!props.addMenuOpen}
            disabled={props.disabled}
            onMouseEnter={(event) => {
              if (props.disabled) return;
              const rect = event.currentTarget.getBoundingClientRect();
              props.onOpenAdd({ x: rect.right + 14, y: rect.top });
            }}
            onMouseLeave={props.onAddMenuMouseLeave}
            onClick={(event) => {
              event.preventDefault();
              const rect = event.currentTarget.getBoundingClientRect();
              props.onToggleAdd({ x: rect.right + 14, y: rect.top });
            }}
          >
            <FlowIcon name="add" />
            <span className="nf-workbench-dot" />
          </button>
        </FlowTooltip>
        <div className="nf-workbench-rail-items">
          {RAIL_PANELS.map(({ panel, icon, label }) => (
            <FlowTooltip key={panel} label={t(label)} side="right">
              <button
                type="button"
                className="nf-workbench-icon nf-workbench-rail-button"
                data-rail-panel={panel}
                aria-label={t(label)}
                aria-expanded={props.leftPanel === panel}
                disabled={props.disabled}
                onClick={() => props.onTogglePanel(panel)}
                onKeyDown={railKeyDown(panel)}
              >
                <FlowIcon className="nf-workbench-idle-icon" name={icon} />
              </button>
            </FlowTooltip>
          ))}
        </div>
      </nav>
      <div className="nf-workbench-bottom">
        <div className="nf-workbench-viewport" role="toolbar" aria-label={t("workbench.view")}>
          <span className="nf-workbench-viewport-inset" aria-hidden="true" />
          {viewportButton(
            "minimap-idle",
            t("workbench.minimap"),
            props.onToggleMinimap,
            props.showMinimap,
            20,
            "minimap-hover",
          )}
          {viewportButton(
            "edge-visibility",
            t(props.showEdges ? "workbench.hideEdges" : "workbench.showEdges"),
            props.onToggleEdges,
            undefined,
            19,
          )}
          {viewportButton(
            "snap-grid-idle",
            t("workbench.snap"),
            props.onToggleSnap,
            props.snapToGrid,
            20,
            "snap-grid-active",
          )}
          {viewportButton(
            "viewport-reset-idle",
            t("workbench.fit"),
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
              aria-valuetext={`${Math.round(props.zoom * 100)}%`}
            />
          </div>
          <output className="nf-workbench-zoom-value" aria-hidden="true">
            {Math.round(props.zoom * 100)}%
          </output>
        </div>
        <NodeFlowShortcutsDialog
          open={props.shortcutsOpen}
          onOpenChange={props.onShortcutsOpenChange}
        >
          <FlowTooltip label={t("workbench.shortcuts")} side="top">
            <DialogTrigger
              className="nf-workbench-help"
              data-shortcuts-trigger="true"
              aria-label={t("workbench.shortcuts")}
              aria-haspopup="dialog"
              aria-expanded={props.shortcutsOpen}
            >
              <FlowIcon name="help" />
            </DialogTrigger>
          </FlowTooltip>
        </NodeFlowShortcutsDialog>
      </div>
      <div className="nf-workbench-top-actions">
        {props.tasks?.(portalContainer)}
        {env.VITE_DESKTOP_MODE ? null : (
          <FlowShareDialog key={props.projectId} projectId={props.projectId} />
        )}
        {props.balanceMicroUsd === undefined ? null : (
          <FlowTooltip label={t("workbench.billing")} side="bottom">
            <button
              type="button"
              className="nf-workbench-action nf-workbench-credits"
              data-balance-trigger="true"
              aria-label={t("balance", { amount: formatBalanceUsd(props.balanceMicroUsd) })}
              aria-haspopup="dialog"
              ref={balanceRef}
              aria-expanded={billingOpen}
              onClick={() => {
                if (!props.onOpenBilling) return;
                setBillingOpen(true);
                props.onOpenBilling();
              }}
            >
              <FlowIcon name="credits" />
              {formatBalanceUsd(props.balanceMicroUsd)}
            </button>
          </FlowTooltip>
        )}
        <FlowTooltip label={t("workbench.exportHint")} side="bottom">
          <button
            type="button"
            className="nf-workbench-action"
            data-export-trigger="true"
            aria-label={t("workbench.export")}
            aria-expanded={props.exportOpen}
            onClick={props.onExport}
          >
            <FlowIcon name="export" />
            <span>{t("workbench.export")}</span>
          </button>
        </FlowTooltip>
        {props.onOpenFlowAgent && (
          <button
            type="button"
            className="nf-workbench-action nf-workbench-flow-agent"
            data-flow-agent-trigger="true"
            aria-label={t("workbench.flowAgent")}
            aria-expanded={!!props.flowAgentOpen}
            disabled={props.disabled}
            onClick={props.onOpenFlowAgent}
          >
            <FlowIcon name="flow-agent" />
            <span>{t("workbench.flowAgent")}</span>
          </button>
        )}
      </div>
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
                disabled={props.disabled}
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
    </div>
  );
}
