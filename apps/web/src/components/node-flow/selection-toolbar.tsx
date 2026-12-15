import { NodeToolbar, Position, useStore } from "@xyflow/react";
import { Fragment, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isNodeFlowNodeLocked } from "@/lib/node-flow";
import { getNodeFlowDownloadTargets } from "@/lib/node-flow-download";
import {
  NODE_FLOW_LAYOUT_DEFAULT_GAP,
  NODE_FLOW_LAYOUT_GAPS,
  type NodeFlowAutoLayoutMode,
} from "@/lib/node-flow-layout-types";
import { getNodeFlowSaveTargets } from "@/lib/node-flow-save-targets";
import { useNodeFlowUI } from "./context";
import { FlowIcon, type FlowIconName } from "./flow-icons";
import { FlowTooltip } from "./reference-tooltip";
import { useNodeFlowDownload } from "./use-node-flow-download";

const actions = ["layout", "stack", "group", "playlist", "download", "save"] as const;

const LAYOUT_MODE_OPTIONS: readonly { mode: NodeFlowAutoLayoutMode; labelKey: string }[] = [
  { mode: "grid", labelKey: "selection.layoutGrid" },
  { mode: "row", labelKey: "selection.layoutRow" },
  { mode: "column", labelKey: "selection.layoutColumn" },
];

function SelectionLayoutMenu({
  ids,
  canLayout,
  lockedCount,
}: {
  ids: string[];
  canLayout: boolean;
  lockedCount: number;
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<NodeFlowAutoLayoutMode>("grid");
  const [gap, setGap] = useState<number>(NODE_FLOW_LAYOUT_DEFAULT_GAP);
  const [applying, setApplying] = useState(false);
  const applyingRef = useRef(false);

  const applyLayout = (nextMode: NodeFlowAutoLayoutMode, nextGap: number) => {
    if (applyingRef.current) {
      return;
    }
    applyingRef.current = true;
    setApplying(true);
    try {
      // The frozen editor callback is synchronous and returns false when nothing was applied.
      if (ui.onLayoutNodes(ids, nextMode, nextGap)) {
        toast.success(t("selection.layoutApplied"));
        setOpen(false);
      } else {
        toast.error(t("selection.layoutFailed"));
      }
    } catch {
      toast.error(t("selection.layoutFailed"));
    } finally {
      applyingRef.current = false;
      setApplying(false);
    }
  };

  return (
    <DropdownMenu
      open={canLayout && open}
      onOpenChange={(nextOpen) => {
        if (nextOpen && !canLayout) return;
        setOpen(nextOpen);
      }}
    >
      <FlowTooltip label={t("selection.layout")}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-disabled={!canLayout}
            aria-label={t("selection.layout")}
            onClick={(event) => event.stopPropagation()}
          >
            <FlowIcon name="selection-layout" />
          </button>
        </DropdownMenuTrigger>
      </FlowTooltip>
      <DropdownMenuContent align="center" sideOffset={10} className="min-w-52 p-2">
        <DropdownMenuLabel className="px-3 pt-1 pb-1 text-xs font-medium text-muted-foreground">
          {t("selection.layout")}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={mode}>
          {LAYOUT_MODE_OPTIONS.map((option) => (
            <DropdownMenuRadioItem
              key={option.mode}
              value={option.mode}
              disabled={applying}
              onSelect={(event) => {
                // Selecting a mode applies immediately, including re-selecting the current mode so
                // a failed attempt can be retried without switching modes.
                event.preventDefault();
                setMode(option.mode);
                applyLayout(option.mode, gap);
              }}
            >
              {t(option.labelKey)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="px-3 pt-1 pb-1 text-xs font-medium text-muted-foreground">
          {t("selection.layoutGap")}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={String(gap)}>
          {NODE_FLOW_LAYOUT_GAPS.map((value) => (
            <DropdownMenuRadioItem
              key={value}
              value={String(value)}
              disabled={applying}
              onSelect={(event) => {
                event.preventDefault();
                setGap(value);
              }}
            >
              {value} px
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <p className="px-3 pt-1 pb-2 text-xs leading-4 text-muted-foreground">
          {t("selection.layoutHint")}
        </p>
        {lockedCount > 0 && (
          <p
            className="px-3 pb-2 text-xs leading-4 text-muted-foreground"
            data-selection-layout-locked-hint
          >
            {t("selection.layoutLockedHint", { count: lockedCount })}
          </p>
        )}
        <DropdownMenuItem
          disabled={applying || !canLayout}
          onSelect={(event) => {
            event.preventDefault();
            applyLayout(mode, gap);
          }}
          className="justify-center font-medium"
        >
          {t("selection.layoutApply")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SelectionDownloadButton({ ids, canDownload }: { ids: string[]; canDownload: boolean }) {
  const { t } = useTranslation("nodeFlow");
  const { downloading, progress, download } = useNodeFlowDownload();
  const enabled = canDownload && !downloading;
  let label = t("selection.download");
  if (downloading) {
    label =
      progress && progress.total > 1
        ? t("selection.downloadingProgress", {
            completed: progress.completed,
            total: progress.total,
          })
        : t("selection.downloading");
  }
  return (
    <FlowTooltip label={label}>
      <button
        type="button"
        aria-disabled={!enabled}
        aria-busy={downloading}
        aria-label={label}
        onClick={
          enabled
            ? () => {
                void download(ids);
              }
            : undefined
        }
      >
        <FlowIcon name="toolbar-download" />
      </button>
    </FlowTooltip>
  );
}

export function NodeFlowSelectionToolbar({ ids }: { ids: string[] }) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const zoom = useStore((state) => state.transform[2]);
  const canSave = !ui.disabled && getNodeFlowSaveTargets(ui.document, ids).length > 0;
  // Locked nodes (active runs) stay fixed, so the layout needs at least two movable members.
  const lockedCount = ids.filter((id) => isNodeFlowNodeLocked(ui.document, id)).length;
  const canLayout = ids.length - lockedCount >= 2 && !ui.disabled;
  const canGroup = ids.length >= 2 && !ui.disabled && !!ui.onGroupSelection;
  const canPlaylist =
    !ui.disabled &&
    !!ui.onCreatePlaylist &&
    ui.document.nodes.filter(
      (node) => ids.includes(node.id) && node.type === "video" && node.media?.url,
    ).length >= 2;
  const canStack = ids.length >= 2 && !ui.disabled && !!ui.onStackSelection;
  const canDownload = !ui.disabled && getNodeFlowDownloadTargets(ui.document, ids).length > 0;
  // Every rendered action maps to a wired handler; unwired ones are not listed above.
  const actionHandlers: Partial<Record<(typeof actions)[number], () => void>> = {
    ...(canSave ? { save: () => ui.onSaveNodes(ids) } : {}),
    ...(canGroup ? { group: () => void ui.onGroupSelection?.(ids) } : {}),
    ...(canPlaylist ? { playlist: () => ui.onCreatePlaylist?.(ids) } : {}),
    ...(canStack ? { stack: () => void ui.onStackSelection?.(ids) } : {}),
  };
  return (
    <NodeToolbar
      nodeId={ids}
      isVisible
      position={Position.Top}
      offset={Math.round(28 * zoom + 12)}
      className="nf-selection-toolbar nodrag nopan nowheel"
    >
      {actions.map((action) => {
        if (action === "layout") {
          return (
            <Fragment key={action}>
              <SelectionLayoutMenu ids={ids} canLayout={canLayout} lockedCount={lockedCount} />
            </Fragment>
          );
        }
        if (action === "download") {
          return (
            <Fragment key={action}>
              <span className="nf-selection-divider" />
              <SelectionDownloadButton ids={ids} canDownload={canDownload} />
            </Fragment>
          );
        }
        if (action === "playlist" && !ui.onCreatePlaylist) return null;
        const handler = actionHandlers[action];
        const label = action === "playlist" ? t("playlist.title") : t(`selection.${action}`);
        return (
          <Fragment key={action}>
            {action === "stack" && <span className="nf-selection-divider" />}
            <FlowTooltip label={label}>
              <button type="button" aria-disabled={!handler} aria-label={label} onClick={handler}>
                <FlowIcon
                  name={
                    action === "playlist" ? "playlist" : (`selection-${action}` as FlowIconName)
                  }
                />
              </button>
            </FlowTooltip>
          </Fragment>
        );
      })}
    </NodeToolbar>
  );
}
