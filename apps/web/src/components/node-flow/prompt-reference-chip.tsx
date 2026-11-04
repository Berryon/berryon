import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor } from "@/components/ui/popover";
import { FlowIcon } from "./reference-icons";
import "./prompt-reference-chip.css";

interface PromptReferenceChipProps {
  title: string;
  src?: string;
  fallbackImage?: boolean;
  selected: boolean;
  disabled: boolean;
  nodeId?: string;
  assetId?: string;
  onDelete: () => void;
  onMoveEarlier?: () => void;
  onMoveLater?: () => void;
}

/** Shared linked/asset image chip; hover timing and geometry follow source KX/Cv/HX. */
export function NodeFlowPromptReferenceChip({
  title,
  src,
  fallbackImage = false,
  selected,
  disabled,
  nodeId,
  assetId,
  onDelete,
  onMoveEarlier,
  onMoveLater,
}: PromptReferenceChipProps) {
  const { t } = useTranslation("nodeFlow");
  const [hovered, setHovered] = useState(false);
  const [open, setOpen] = useState(false);
  const [previewMounted, setPreviewMounted] = useState(false);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelOpen = () => {
    if (openTimer.current !== null) clearTimeout(openTimer.current);
    openTimer.current = null;
  };
  const cancelClose = () => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  useEffect(
    () => () => {
      if (openTimer.current !== null) clearTimeout(openTimer.current);
      if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    },
    [],
  );
  const enterChip = () => {
    cancelOpen();
    cancelClose();
    setHovered(true);
    if (src) {
      openTimer.current = setTimeout(() => {
        setPreviewMounted(true);
        setOpen(true);
      }, 300);
    }
  };
  const leave = () => {
    cancelOpen();
    cancelClose();
    setHovered(false);
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  };
  const enterPreview = () => {
    cancelOpen();
    cancelClose();
    setHovered(true);
    setOpen(true);
  };
  // Selected chips (click/keyboard) also expose the actions, so touch/keyboard users can move or
  // remove a reference without relying on hover.
  const showActions = !disabled && (hovered || selected);
  return (
    <Popover open={open && Boolean(src)}>
      <PopoverAnchor asChild>
        {/* biome-ignore lint/a11y/useSemanticElements: A ProseMirror inline atom must remain a span, not a block fieldset. */}
        <span
          className="nf-prompt-reference"
          role="group"
          aria-label={title}
          data-reference-node-id={nodeId}
          data-reference-asset-id={assetId}
          data-selected={selected || undefined}
          onMouseEnter={enterChip}
          onMouseLeave={leave}
        >
          {showActions ? (
            <span className="nf-prompt-reference-actions">
              {onMoveEarlier && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="nf-prompt-reference-move"
                  aria-label={t("promptEditor.moveReferenceEarlier")}
                  title={t("promptEditor.moveReferenceEarlier")}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onMoveEarlier();
                  }}
                >
                  <CaretLeftIcon aria-hidden />
                </Button>
              )}
              {onMoveLater && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="nf-prompt-reference-move"
                  aria-label={t("promptEditor.moveReferenceLater")}
                  title={t("promptEditor.moveReferenceLater")}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onMoveLater();
                  }}
                >
                  <CaretRightIcon aria-hidden />
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="nf-prompt-reference-remove"
                aria-label={t("promptEditor.removeReference")}
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (!disabled) onDelete();
                }}
              >
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M18 6l-12 12" />
                  <path d="M6 6l12 12" />
                </svg>
              </Button>
            </span>
          ) : (
            (src || fallbackImage) && (
              <span className="nf-prompt-reference-image">
                {src ? (
                  <CdnImage src={src} alt="" draggable={false} />
                ) : (
                  <FlowIcon name="image-title" className="nf-prompt-reference-fallback" />
                )}
              </span>
            )
          )}
          <span className="nf-prompt-reference-label">{title}</span>
        </span>
      </PopoverAnchor>
      <PopoverPrimitive.Portal forceMount>
        <PopoverPrimitive.Content
          forceMount
          className="nf-prompt-reference-popover nodrag nopan nowheel"
          side="top"
          align="center"
          sideOffset={6}
          onMouseEnter={enterPreview}
          onMouseLeave={leave}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          {previewMounted && (
            <div className="nf-prompt-reference-preview">
              <CdnImage src={src} alt={title} draggable={false} />
            </div>
          )}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </Popover>
  );
}
