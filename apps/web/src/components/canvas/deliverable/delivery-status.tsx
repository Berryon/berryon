import { ArrowClockwise, CaretDown, DownloadSimple } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useBillingEnabled, useCostLabel } from "@/lib/billing-display";
import { triggerBlobDownload } from "@/lib/download-utils";
import { buildDeliveryZip, fetchSlotFile } from "./delivery-export";
import {
  acceptedSlot,
  canConfirmRedo,
  completeManifest,
  deliveryStateKey,
  quoteSlotRedo,
  slotLabel,
} from "./delivery-state";
import type { Delivery, ProjectLedger, RedoQuote } from "./ledger-adapter";

export function DeliveryStatus({
  delivery,
  title,
  ledger,
  restore,
  removed,
}: {
  delivery: Delivery;
  title: string;
  ledger: ProjectLedger;
  restore: () => void;
  removed: boolean;
}) {
  const { t, i18n } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const billingEnabled = useBillingEnabled();
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"zip" | "file" | "redo" | null>(null);
  const [quote, setQuote] = useState<RedoQuote | null>(null);
  const slots = delivery.slots;
  const failures = slots
    .filter((slot) => slot.state === "failed")
    .map((slot) => t("delivery.slotFailed", { name: slotLabel(delivery, slot, i18n.languages) }));
  const progress = t("delivery.progress", {
    ready: slots.filter(acceptedSlot).length,
    total: slots.length,
  });
  const quotedSlot = slots.find((slot) => slot.slotKey === quote?.slotKey);
  async function perform(kind: "zip" | "file" | "redo", action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch {
      setError(kind);
    } finally {
      setBusy(false);
    }
  }
  function downloadAll() {
    void perform("zip", async () =>
      triggerBlobDownload(await buildDeliveryZip(delivery), `${delivery.title}.zip`),
    );
  }
  return (
    <section className="min-w-0 rounded-xl border border-border bg-card p-3 text-card-foreground shadow-lg">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          className="min-w-0 flex-1 justify-between gap-3 text-left h-auto px-1"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <span className="min-w-0">
            <span className="block truncate font-semibold">{title}</span>
            <span role="status" className="block whitespace-normal text-xs text-muted-foreground">
              {[progress, ...failures].join(" · ")}
            </span>
          </span>
          <CaretDown className={expanded ? "rotate-180" : ""} />
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!completeManifest(delivery) || busy}
          onClick={downloadAll}
        >
          <DownloadSimple />
          {t(error === "zip" ? "delivery.retryZip" : "delivery.downloadAll")}
        </Button>
      </div>
      {expanded && (
        <ol className="mt-2 divide-y divide-border border-t border-border">
          {slots.map((slot) => {
            const offer = quoteSlotRedo(delivery, slot);
            const label = slotLabel(delivery, slot, i18n.languages);
            return (
              <li key={slot.slotKey} className="flex items-center gap-2 py-2 text-xs">
                <span className="flex-1">
                  <span className="block font-medium">{label}</span>
                  <span className="text-muted-foreground">
                    {[t(deliveryStateKey(slot.state)), slot.failureReason]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                {acceptedSlot(slot) && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t("delivery.downloadSlot", { name: label })}
                    disabled={busy}
                    onClick={() =>
                      void perform("file", async () => {
                        const file = await fetchSlotFile(slot.artifact!);
                        triggerBlobDownload(file.blob, file.fileName);
                      })
                    }
                  >
                    <DownloadSimple />
                  </Button>
                )}
                {offer && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    aria-label={t("delivery.redoSlot", { name: label })}
                    onClick={() =>
                      void perform("redo", async () => setQuote(await ledger.quoteRedo(offer)))
                    }
                  >
                    <ArrowClockwise />
                    {billingEnabled
                      ? t("delivery.price", { cost: costLabel(offer.listedMicroUsd) })
                      : t("delivery.redoSlot", { name: label })}
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {removed && (
        <Button size="sm" variant="outline" onClick={restore}>
          {t("delivery.restore")}
        </Button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {t(`delivery.errors.${error}`)}
        </p>
      )}
      <AlertDialog
        open={!!quote}
        onOpenChange={(open) => {
          if (!open) setQuote(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("delivery.redoSlot", {
                name: quotedSlot && slotLabel(delivery, quotedSlot, i18n.languages),
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {billingEnabled && quote
                ? t("delivery.confirmPrice", { cost: costLabel(quote.microUsd) })
                : t("delivery.confirm")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={!quote || !canConfirmRedo(delivery, quote, Date.now()) || busy}
              onClick={() => {
                if (!quote || !canConfirmRedo(delivery, quote, Date.now())) {
                  setError("redo");
                  return;
                }
                void perform("redo", () => ledger.confirmRedo(quote));
              }}
            >
              {t("delivery.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
