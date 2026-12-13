import { BracketsCurlyIcon, CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { TLImageShape, TLVideoShape } from "tldraw";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type DebugShape = TLImageShape | TLVideoShape;

export function ShapeDebugPopover({ shape, className }: { shape: DebugShape; className?: string }) {
  const { t } = useTranslation("canvas");
  const [copied, setCopied] = useState(false);
  const debugJson = useMemo(() => JSON.stringify(shape, null, 2), [shape]);

  const copyDebugJson = async () => {
    try {
      await navigator.clipboard.writeText(debugJson);
      setCopied(true);
      toast.success(t("debugShape.copied"));
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error(t("debugShape.copyFailed"));
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("debugShape.button")}
          title={t("debugShape.button")}
          className={cn(
            "h-8 w-8 rounded border border-border/80 bg-popover/95 text-muted-foreground backdrop-blur-md hover:bg-accent hover:text-foreground",
            className,
          )}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <BracketsCurlyIcon className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={6}
        collisionPadding={16}
        style={{ zIndex: 320 }}
        className="w-[420px] max-w-[calc(100vw-32px)] overflow-hidden rounded-xl border-border/80 bg-popover/95 p-0 shadow-[0_18px_44px_rgba(0,0,0,0.48)] backdrop-blur-xl"
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border/80 px-3 py-2.5">
          <div className="min-w-0">
            <div className="text-xs font-medium text-foreground">{t("debugShape.title")}</div>
            <div className="truncate font-mono text-[10px] text-muted-foreground">{shape.id}</div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 rounded-lg"
            aria-label={t("debugShape.copy")}
            title={t("debugShape.copy")}
            onClick={copyDebugJson}
          >
            {copied ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
          </Button>
        </div>
        <pre className="max-h-[min(520px,var(--radix-popover-content-available-height))] overflow-auto bg-background p-3 font-mono text-[11px] leading-relaxed text-foreground">
          {debugJson}
        </pre>
      </PopoverContent>
    </Popover>
  );
}
