import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface ShortcutColumn {
  heading: string;
  items: readonly { label: string; keys: readonly string[] }[];
}

export function ShortcutsDialog({
  open,
  onOpenChange,
  columns,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  columns: readonly ShortcutColumn[];
}) {
  const { t } = useTranslation("canvas");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        style={{ zIndex: 520 }}
        onKeyDown={(event) => {
          if (event.key === "?" && !event.metaKey && !event.ctrlKey && !event.altKey) {
            event.preventDefault();
            onOpenChange(false);
          }
        }}
        className="top-auto bottom-4 left-1/2 max-h-[min(78dvh,640px)] w-[min(96vw,1080px)] max-w-none -translate-x-1/2 translate-y-0 overflow-y-auto rounded-2xl border border-white/12 bg-zinc-950/95 p-5 text-zinc-100 shadow-[0_28px_80px_rgba(0,0,0,0.72)] backdrop-blur-xl data-[state=closed]:slide-out-to-bottom-4 data-[state=open]:slide-in-from-bottom-4 sm:bottom-6 sm:p-6"
      >
        <DialogHeader className="pb-1 text-left">
          <DialogTitle className="text-base font-semibold text-zinc-50">
            {t("shortcutsMenus.shortcutsModal.title")}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t("shortcutsMenus.shortcutsModal.title")}
          </DialogDescription>
        </DialogHeader>

        <div
          className={cn(
            "grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3",
            columns.length > 4 ? "lg:grid-cols-5" : "lg:grid-cols-4",
          )}
        >
          {columns.map((column) => (
            <section key={column.heading} className="min-w-0 space-y-2.5">
              <h3 className="border-b border-white/10 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                {column.heading}
              </h3>
              <ul className="space-y-1.5">
                {column.items.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-center justify-between gap-2 text-xs leading-5"
                  >
                    <span className="min-w-0 truncate text-zinc-200" title={item.label}>
                      {item.label}
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5">
                      {item.keys.map((keyLabel, index) => (
                        <kbd
                          // biome-ignore lint/suspicious/noArrayIndexKey: static shortcut key sequence
                          key={`${item.label}-${index}`}
                          className="inline-flex min-w-5 items-center justify-center rounded border border-white/15 bg-white/8 px-1.5 py-0.5 font-sans text-[10px] font-medium leading-none text-zinc-200"
                        >
                          {keyLabel}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
