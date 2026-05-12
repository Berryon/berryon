import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SparkleIcon } from "@phosphor-icons/react";

interface BrandKitPillProps {
  brandName: string;
  onClick: () => void;
  className?: string;
}

export function BrandKitPill({ brandName, onClick, className }: BrandKitPillProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      className={cn(
        "h-8 rounded-full border-border/80 bg-popover/75 px-3 text-xs font-medium text-foreground backdrop-blur-md hover:bg-accent/85 hover:text-foreground",
        className,
      )}
    >
      <SparkleIcon className="h-3.5 w-3.5" />
      <span className="max-w-32 truncate">{brandName}</span>
    </Button>
  );
}
