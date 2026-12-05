import { X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { MarketingToolHistory } from "../../../marketing/components/marketing/MarketingToolHistory";
import { accountCopy } from "../../../marketing/data/locales/account";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

export function GenerationsDialog({
  locale,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: {
  locale: MarketingLocale;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const copy = accountCopy[locale];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={onCloseAutoFocus}
        hideCloseButton
        className="flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-4xl flex-col gap-0 overflow-hidden rounded-2xl p-0"
        style={{ zIndex: 60 }}
      >
        <div className="shrink-0 border-b border-border px-5 py-5 pr-12 sm:px-6">
          <DialogTitle>{copy.history}</DialogTitle>
          <DialogDescription className="mt-2">{copy.historyAll}</DialogDescription>
        </div>
        <DialogClose asChild>
          <Button
            variant="ghost"
            className="absolute right-2 top-2 size-11 p-0"
            aria-label={copy.close}
          >
            <X aria-hidden className="size-4" />
          </Button>
        </DialogClose>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6">
          {open ? <MarketingToolHistory locale={locale} isSignedIn={true} /> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
