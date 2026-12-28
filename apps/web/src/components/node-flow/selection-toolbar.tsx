import {
  CaretDownIcon,
  DownloadSimpleIcon,
  FilmSlateIcon,
  FloppyDiskIcon,
  type Icon,
  SelectionAllIcon,
  SquaresFourIcon,
  StackIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  multiSelectToolbarButtonClass,
  multiSelectToolbarClass,
} from "@/components/canvas/floating-surface";
import { BerryOrbit } from "@/components/common/berryon-loader";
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
import { cn } from "@/lib/utils";
import { useNodeFlowUI } from "./context";
import { SelectionFrame, useSelectionFrame } from "./selected-node-frame";
import { useNodeFlowDownload } from "./use-node-flow-download";

const LAYOUT_MODES: readonly { mode: NodeFlowAutoLayoutMode; labelKey: string }[] = [
  { mode: "grid", labelKey: "selection.layoutGrid" },
  { mode: "row", labelKey: "selection.layoutRow" },
  { mode: "column", labelKey: "selection.layoutColumn" },
];

const buttonClass = cn(
  multiSelectToolbarButtonClass,
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40",
);

function SelectionLayoutMenu({ ids }: { ids: string[] }) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const { compact } = useSelectionFrame();
  const [gap, setGap] = useState<number>(NODE_FLOW_LAYOUT_DEFAULT_GAP);
  const label = t("selection.layout");
  const apply = (mode: NodeFlowAutoLayoutMode) => {
    if (!ui.onLayoutNodes(ids, mode, gap)) toast.error(t("selection.layoutFailed"));
  };
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={buttonClass}
          aria-label={label}
          title={compact ? label : undefined}
        >
          <SquaresFourIcon className="h-4 w-4" />
          {!compact && <span>{label}</span>}
          <CaretDownIcon className="h-3 w-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        collisionPadding={8}
        className="nodrag nopan nowheel z-[300] w-48"
      >
        {LAYOUT_MODES.map(({ mode, labelKey }) => (
          <DropdownMenuItem key={mode} onSelect={() => apply(mode)}>
            {t(labelKey)}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {t("selection.layoutGap")}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={String(gap)}>
          {NODE_FLOW_LAYOUT_GAPS.map((value) => (
            <DropdownMenuRadioItem
              key={value}
              value={String(value)}
              onSelect={(event) => {
                event.preventDefault();
                setGap(value);
              }}
            >
              {value} px
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SelectionAction({
  label,
  icon: ActionIcon,
  busy = false,
  onSelect,
}: {
  label: string;
  icon: Icon;
  busy?: boolean;
  onSelect: () => void;
}) {
  const { compact } = useSelectionFrame();
  return (
    <button
      type="button"
      className={buttonClass}
      aria-label={label}
      aria-busy={busy || undefined}
      title={compact ? label : undefined}
      disabled={busy}
      onClick={onSelect}
    >
      {busy ? <BerryOrbit /> : <ActionIcon className="h-4 w-4" />}
      {!compact && <span>{label}</span>}
    </button>
  );
}

function SelectionDownload({ ids }: { ids: string[] }) {
  const { t } = useTranslation("nodeFlow");
  const { downloading, progress, download } = useNodeFlowDownload();
  let label = t("selection.download");
  if (downloading)
    label =
      progress && progress.total > 1
        ? t("selection.downloadingProgress", {
            completed: progress.completed,
            total: progress.total,
          })
        : t("selection.downloading");
  return (
    <SelectionAction
      label={label}
      icon={DownloadSimpleIcon}
      busy={downloading}
      onSelect={() => void download(ids)}
    />
  );
}

export function NodeFlowSelectionToolbar({ ids }: { ids: string[] }) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const label = t("selected.count", { count: ids.length });
  // Locked nodes (active runs) stay fixed, so the layout needs at least two movable members.
  const movable = ids.filter((id) => !isNodeFlowNodeLocked(ui.document, id)).length;
  const videos = ui.document.nodes.filter(
    (node) => ids.includes(node.id) && node.type === "video" && node.media?.url,
  ).length;
  const enabled = !ui.disabled && ids.length >= 2;
  return (
    <SelectionFrame
      nodeIds={ids}
      label={label}
      toolbarClassName={cn(multiSelectToolbarClass, "absolute justify-start")}
      toolbar={
        <>
          <span className="px-2 text-[13px] text-muted-foreground">{label}</span>
          {enabled && movable >= 2 && <SelectionLayoutMenu ids={ids} />}
          {enabled && ui.onGroupSelection && (
            <SelectionAction
              label={t("selection.group")}
              icon={SelectionAllIcon}
              onSelect={() => ui.onGroupSelection?.(ids)}
            />
          )}
          {enabled && ui.onStackSelection && (
            <SelectionAction
              label={t("selection.stack")}
              icon={StackIcon}
              onSelect={() => ui.onStackSelection?.(ids)}
            />
          )}
          {enabled && ui.onCreatePlaylist && videos >= 2 && (
            <SelectionAction
              label={t("playlist.title")}
              icon={FilmSlateIcon}
              onSelect={() => ui.onCreatePlaylist?.(ids)}
            />
          )}
          {!ui.disabled && getNodeFlowSaveTargets(ui.document, ids).length > 0 && (
            <SelectionAction
              label={t("selection.save")}
              icon={FloppyDiskIcon}
              onSelect={() => ui.onSaveNodes(ids)}
            />
          )}
          {!ui.disabled && getNodeFlowDownloadTargets(ui.document, ids).length > 0 && (
            <SelectionDownload ids={ids} />
          )}
        </>
      }
    />
  );
}
