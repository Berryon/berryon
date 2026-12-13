import { useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./image-parameters.css";
import "./tooltip.css";
import "./image-model-menu.css";

export interface NodeFlowImageModelOption {
  id: string;
  name: string;
  icon: string;
  resolution?: string;
  descriptor?: string;
  tag?: { label: string; kind: "new" | "popular" };
  unavailableReason?: string;
}

export interface NodeFlowImageModelMenuProps {
  selectedId: string;
  options: readonly NodeFlowImageModelOption[];
  disabled: boolean;
  label: string;
  onChange: (id: string) => void;
}

function ResolutionGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
      <path
        d="M8.62504 2.25C8.78805 2.25 8.94881 2.27854 9.09461 2.33335C9.24041 2.38816 9.36723 2.46774 9.46503 2.56579L11.04 4.14474C11.1751 4.2802 11.2487 4.44472 11.2499 4.61402C11.2511 4.78332 11.1799 4.94844 11.0468 5.085L6.85215 9.42158C6.7549 9.52322 6.62689 9.60601 6.47869 9.66311C6.33049 9.72021 6.16661 9.75 6.00009 9.75C5.83356 9.75 5.66916 9.72021 5.52096 9.66311C5.37276 9.60601 5.24475 9.52322 5.1475 9.42158L0.952821 5.085C0.819793 4.9484 0.748695 4.78326 0.750018 4.61396C0.751342 4.44465 0.825017 4.28015 0.960171 4.14474L2.53409 2.56697C2.63184 2.4686 2.75876 2.38873 2.90476 2.3337C3.05076 2.27867 3.21182 2.25002 3.37513 2.25H8.62504Z"
        stroke="currentColor"
        strokeOpacity="0.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1="3.5"
        y1="4"
        x2="4.75"
        y2="4"
        stroke="currentColor"
        strokeOpacity="0.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function NodeFlowImageModelMenu({
  selectedId,
  options,
  disabled,
  label,
  onChange,
}: NodeFlowImageModelMenuProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.id === selectedId);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          disabled={disabled}
          aria-label={label}
          className="nf-image-model-trigger nodrag nopan nowheel"
        >
          {selected && (
            <CdnImage src={selected.icon} alt="" className="nf-image-model-trigger-icon" />
          )}
          <span>{selected?.name ?? label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={8}
        aria-label={label}
        className="nf-image-controls-popover nf-image-model-popover nodrag nopan nowheel"
      >
        <TooltipProvider>
          <div ref={nodeFlowWheelGuard} className="nf-image-model-list">
            {options.map((option) => {
              const unavailable = disabled || option.unavailableReason !== undefined;
              const row = (
                <Button
                  key={option.id}
                  data-model-id={option.id}
                  type="button"
                  variant="ghost"
                  tabIndex={-1}
                  aria-pressed={option.id === selectedId}
                  aria-disabled={unavailable}
                  className="nf-image-model-option"
                  onClick={() => {
                    if (unavailable) return;
                    onChange(option.id);
                    setOpen(false);
                  }}
                >
                  <span className="nf-image-model-option-content">
                    <span className="nf-image-model-option-heading">
                      <CdnImage src={option.icon} alt="" className="nf-image-model-option-icon" />
                      <span className="nf-image-model-option-name">{option.name}</span>
                      {option.tag && (
                        <span className="nf-image-model-tag" data-kind={option.tag.kind}>
                          {option.tag.label}
                        </span>
                      )}
                    </span>
                    {(option.resolution || option.descriptor) && (
                      <span className="nf-image-model-option-badges">
                        {option.resolution && (
                          <span className="nf-image-model-badge">
                            <ResolutionGlyph />
                            <span>{option.resolution}</span>
                          </span>
                        )}
                        {option.descriptor && (
                          <span className="nf-image-model-badge">{option.descriptor}</span>
                        )}
                      </span>
                    )}
                  </span>
                  {(option.unavailableReason !== undefined || option.id === selectedId) && (
                    <span className="nf-image-model-check" aria-hidden>
                      <svg
                        aria-hidden
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        {option.unavailableReason !== undefined ? (
                          <>
                            <path d="M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-6z" />
                            <path d="M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0" />
                            <path d="M8 11v-4a4 4 0 1 1 8 0v4" />
                          </>
                        ) : (
                          <path d="M5 12l5 5l10 -10" />
                        )}
                      </svg>
                    </span>
                  )}
                </Button>
              );

              if (!option.unavailableReason) return row;
              return (
                <Tooltip key={option.id}>
                  <TooltipTrigger asChild>{row}</TooltipTrigger>
                  <TooltipContent
                    className="nf-reference-tooltip nf-image-model-tooltip"
                    side="right"
                  >
                    {option.unavailableReason}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </TooltipProvider>
      </PopoverContent>
    </Popover>
  );
}
