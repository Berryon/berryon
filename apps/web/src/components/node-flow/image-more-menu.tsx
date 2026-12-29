import {
  ArrowsOutSimpleIcon,
  CropIcon,
  CubeIcon,
  DotsThreeIcon,
  EraserIcon,
  FloppyDiskIcon,
  FrameCornersIcon,
  GridFourIcon,
  GridNineIcon,
  SunIcon,
  UploadSimpleIcon,
  UserFocusIcon,
} from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { floatingToolbarButtonClass } from "@/components/canvas/floating-surface";
import { BerryOrbit } from "@/components/common/berryon-loader";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { NodeFlowImageEditSource } from "@/lib/node-flow-image-edit-types";
import { NODE_FLOW_IMAGE_GRID_SIZES, type NodeFlowImageGridSize } from "@/lib/node-flow-image-grid";
import { cn } from "@/lib/utils";
import type { FlowImageOperation } from "./ai-image-edit-dialog";
import { useSelectionFrame } from "./selected-node-frame";
import { nodeFlowWheelGuard } from "./wheel-guard";

const AI_ITEMS = [
  { operation: "erase", icon: EraserIcon },
  { operation: "angle", icon: CubeIcon },
  { operation: "relight", icon: SunIcon },
  { operation: "storyboard", icon: GridNineIcon },
  { operation: "turnaround", icon: UserFocusIcon },
] as const satisfies readonly { operation: FlowImageOperation; icon: typeof EraserIcon }[];

export interface NodeFlowImageMoreMenuProps {
  source: NodeFlowImageEditSource | null;
  disabled: boolean;
  onSplit: (grid: NodeFlowImageGridSize) => Promise<void> | void;
  onOperation?: (operation: FlowImageOperation) => void;
  onCrop?: () => void;
  onResize?: () => void;
  onReplace?: () => void;
  onPreview?: () => void;
  onSave?: () => void;
}

export function NodeFlowImageMoreMenu({
  source,
  disabled,
  onSplit,
  onOperation,
  onCrop,
  onResize,
  onReplace,
  onPreview,
  onSave,
}: NodeFlowImageMoreMenuProps) {
  const { t } = useTranslation("nodeFlow");
  const { compact } = useSelectionFrame();
  const [splitting, setSplitting] = useState(false);
  const splittingRef = useRef(false);
  const unavailable = disabled || source === null;
  const label = t("selected.more");

  const split = async (grid: NodeFlowImageGridSize) => {
    if (splittingRef.current || unavailable) return;
    splittingRef.current = true;
    setSplitting(true);
    try {
      await onSplit(grid);
    } finally {
      splittingRef.current = false;
      setSplitting(false);
    }
  };

  return (
    <DropdownMenu modal={false} handoffScope={source?.nodeId}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={floatingToolbarButtonClass}
          data-image-more-trigger="true"
          aria-label={label}
          aria-busy={splitting}
          title={compact ? label : undefined}
        >
          {splitting ? (
            <BerryOrbit className="size-4" />
          ) : (
            <DotsThreeIcon className="h-4 w-4" weight="bold" />
          )}
          {!compact && <span>{label}</span>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        ref={nodeFlowWheelGuard}
        align="end"
        side="bottom"
        collisionPadding={8}
        className="nodrag nopan nowheel z-[300] max-h-[min(90dvh,var(--radix-dropdown-menu-content-available-height,90dvh))] w-60 max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain"
      >
        {onOperation && (
          <>
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              {t("selected.aiTools")}
            </DropdownMenuLabel>
            {AI_ITEMS.map(({ operation, icon: Icon }) => (
              <DropdownMenuItem
                key={operation}
                disabled={unavailable}
                onSelectAfterClose={() => onOperation(operation)}
              >
                <Icon />
                {t(`aiEdit.${operation}`)}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {t("selected.adjust")}
        </DropdownMenuLabel>
        {onCrop && (
          <DropdownMenuItem disabled={unavailable} onSelectAfterClose={onCrop}>
            <CropIcon />
            {t("p1.tools.crop")}
          </DropdownMenuItem>
        )}
        {onResize && (
          <DropdownMenuItem disabled={unavailable} onSelectAfterClose={onResize}>
            <FrameCornersIcon />
            {t("p1.tools.resize")}
          </DropdownMenuItem>
        )}
        <DropdownMenuGroup
          aria-label={t("selected.splitGrid")}
          className="flex items-center gap-0.5"
        >
          <span
            aria-hidden
            className={cn(
              "flex flex-1 items-center gap-2 whitespace-nowrap pl-3 text-sm [&_svg]:size-4",
              (unavailable || splitting) && "opacity-50",
            )}
          >
            <GridFourIcon />
            {t("selected.splitGrid")}
          </span>
          {NODE_FLOW_IMAGE_GRID_SIZES.map((grid) => (
            <DropdownMenuItem
              key={grid}
              data-image-split={grid}
              aria-label={t("selected.split", { size: grid })}
              className="shrink-0 px-1.5 text-xs tabular-nums"
              disabled={unavailable || splitting}
              onSelect={() => void split(grid)}
            >
              {`${grid}×${grid}`}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        {(onReplace || onPreview || onSave) && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              {t("selected.file")}
            </DropdownMenuLabel>
          </>
        )}
        {onPreview && (
          <DropdownMenuItem onSelectAfterClose={onPreview}>
            <ArrowsOutSimpleIcon />
            {t("media.preview")}
          </DropdownMenuItem>
        )}
        {onReplace && (
          <DropdownMenuItem disabled={disabled} onSelect={onReplace}>
            <UploadSimpleIcon />
            {t("selected.replace")}
          </DropdownMenuItem>
        )}
        {onSave && (
          <DropdownMenuItem disabled={disabled} onSelect={onSave}>
            <FloppyDiskIcon />
            {t("saveResult")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
