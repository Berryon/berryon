import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import "./media-load-error.css";

interface NodeFlowMediaLoadErrorProps {
  message: string;
  retryLabel: string;
  onRetry: () => void;
  className?: string;
}

/**
 * In-place media load failure. The retry action is owned by the caller and only
 * remounts the same media URL; this component never changes media identity.
 */
export function NodeFlowMediaLoadError({
  message,
  retryLabel,
  onRetry,
  className,
}: NodeFlowMediaLoadErrorProps) {
  return (
    <div role="alert" className={cn("nf-media-load-error nodrag nopan", className)}>
      <p className="nf-media-load-error-message">{message}</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="nf-media-load-error-retry"
        aria-label={retryLabel}
        onClick={onRetry}
      >
        {retryLabel}
      </Button>
    </div>
  );
}
