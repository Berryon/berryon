import { ImageBrokenIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface NodeFlowMediaLoadErrorProps {
  message: string;
  retryLabel: string;
  onRetry: () => void;
  className?: string;
}

/**
 * In-place media load failure. The retry action is owned by the caller and only remounts the same
 * media URL. The canvas keeps panning and zooming through everything except the retry button.
 */
export function NodeFlowMediaLoadError({
  message,
  retryLabel,
  onRetry,
  className,
}: NodeFlowMediaLoadErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        "berry-media pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden rounded-xl",
        className,
      )}
    >
      <div
        className="flex shrink-0 flex-col items-center gap-2 px-3 text-center"
        style={{
          width: "calc(100% * var(--canvas-zoom, 1))",
          transform: "scale(var(--canvas-inv-zoom, 1))",
        }}
      >
        <ImageBrokenIcon size={18} className="text-muted-foreground" aria-hidden />
        <p className="text-xs">{message}</p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="nodrag nopan pointer-events-auto h-7 px-2.5 text-xs"
          onClick={onRetry}
        >
          {retryLabel}
        </Button>
      </div>
    </div>
  );
}
