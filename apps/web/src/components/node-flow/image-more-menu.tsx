import { GridNineIcon } from "@phosphor-icons/react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NodeFlowImageEditSource } from "@/lib/node-flow-image-edit-types";
import { NODE_FLOW_IMAGE_GRID_SIZES, type NodeFlowImageGridSize } from "@/lib/node-flow-image-grid";
import { FlowIcon } from "./flow-icons";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./image-more-menu.css";

export interface NodeFlowImageMoreMenuProps {
  /** Null while the image node has no media yet; splitting then stays unavailable. */
  source: NodeFlowImageEditSource | null;
  disabled: boolean;
  onSplit: (grid: NodeFlowImageGridSize) => Promise<void> | void;
}

/**
 * IM16 "more" tool for image nodes: a small quick-split menu (2×2 / 3×3 / 4×4).
 *
 * The menu owns its transient states: the trigger is unusable without a source or while the
 * canvas is disabled, and a split disables the options and shows progress until the provider
 * pipeline resolves. Everything user-visible comes from the nodeFlow i18n namespace.
 */
export function NodeFlowImageMoreMenu({ source, disabled, onSplit }: NodeFlowImageMoreMenuProps) {
  const { t } = useTranslation("nodeFlow");
  const [open, setOpen] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const splittingRef = useRef(false);
  const unavailable = disabled || source === null;

  const split = useCallback(
    async (grid: NodeFlowImageGridSize) => {
      if (splittingRef.current || unavailable) return;
      splittingRef.current = true;
      setSplitting(true);
      try {
        await onSplit(grid);
        setOpen(false);
      } finally {
        splittingRef.current = false;
        setSplitting(false);
      }
    },
    [onSplit, unavailable],
  );

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="nf-media-tool"
        disabled={unavailable || splitting}
        aria-label={t(splitting ? "imageTools.splitting" : "aiEdit.splitNine")}
        title={t("aiEdit.splitNine")}
        onClick={() => void split(3)}
      >
        <GridNineIcon aria-hidden />
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="nf-media-tool"
            data-image-more-trigger="true"
            disabled={unavailable || splitting}
            aria-label={t("imageTools.moreTitle")}
            title={t("imageTools.moreTitle")}
          >
            <FlowIcon name="toolbar-more" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="bottom"
          align="start"
          sideOffset={8}
          aria-label={t("imageTools.moreTitle")}
          className="nf-image-controls-popover nf-image-more-popover nodrag nopan nowheel"
        >
          <div ref={nodeFlowWheelGuard} className="nf-image-more-list">
            <span className="nf-image-more-heading">{t("imageTools.quickSplit")}</span>
            {NODE_FLOW_IMAGE_GRID_SIZES.map((grid) => (
              <Button
                key={grid}
                type="button"
                variant="ghost"
                className="nf-image-more-option"
                data-image-split={grid}
                disabled={unavailable || splitting}
                onClick={() => void split(grid)}
              >
                {t("imageTools.splitGrid", { size: grid })}
              </Button>
            ))}
            {splitting && (
              <span role="status" className="nf-image-more-status">
                {t("imageTools.splitting")}
              </span>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}
