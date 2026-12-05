import { XIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";

/**
 * Shared chrome for rail panels (Assets, Tasks, Layers, etc.). Kept in its
 * own file so the rail toolbar and `LayersPanel` can use an identical header
 * without a circular import between them.
 */

export function PanelHeader({ title, onClose }: { title: string; onClose: () => void }) {
  const { t } = useTranslation("canvas");
  return (
    <div className="mb-2 flex items-center justify-between px-1">
      <div className="text-[13px] font-semibold text-foreground">{title}</div>
      <button
        type="button"
        aria-label={t("rail.copy.close")}
        onClick={onClose}
        className="flex h-8 w-8 items-center justify-center rounded-[6px] text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
      >
        <XIcon className="h-3.5 w-3.5" weight="bold" />
      </button>
    </div>
  );
}

export function PanelPlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-[10px] bg-muted/40 px-3 py-3">
      <div className="text-[14px] font-semibold text-foreground">{title}</div>
      <div className="mt-1 text-[11px] leading-4 text-muted-foreground">{description}</div>
    </div>
  );
}
