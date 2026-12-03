import { CheckCircle, PencilSimple, Trash, WarningCircle } from "@phosphor-icons/react";
import type { EditTextLabRecognizeResponse, OcrRegion } from "@repo/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function EditTextLabRegions({
  regions,
  selectedRegionId,
  sourceText,
  replacementText,
  drawing,
  recognition,
  recognizing,
  disabled,
  onSelectRegion,
  onRemoveRegion,
  onSourceTextChange,
  onReplacementTextChange,
  onStartDrawing,
}: {
  regions: readonly OcrRegion[];
  selectedRegionId: string | null;
  sourceText: string;
  replacementText: string;
  drawing: boolean;
  recognition: EditTextLabRecognizeResponse | null;
  recognizing: boolean;
  disabled: boolean;
  onSelectRegion: (region: OcrRegion) => void;
  onRemoveRegion: (regionId: string) => void;
  onSourceTextChange: (value: string) => void;
  onReplacementTextChange: (value: string) => void;
  onStartDrawing: () => void;
}) {
  const { t } = useTranslation("editTextLab");
  const selected = regions.find((region) => region.id === selectedRegionId) ?? null;
  let status: { icon: ReactNode; label: string } | null = null;
  if (recognizing) {
    status = { icon: <BerryonLoader size="inline" />, label: t("ocr.running") };
  } else if (recognition?.status === "succeeded") {
    status = { icon: <CheckCircle weight="fill" />, label: t("ocr.succeeded") };
  } else if (recognition?.status === "failed") {
    status = { icon: <WarningCircle />, label: t("ocr.failed") };
  }

  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-medium text-sm">{t("ocr.title")}</h2>
          {status ? (
            <div className="mt-1 flex items-center gap-1 text-muted-foreground text-xs">
              {status.icon}
              <span>{status.label}</span>
              {recognition ? (
                <span>· {t("ocr.duration", { duration: recognition.durationMs })}</span>
              ) : null}
            </div>
          ) : null}
        </div>
        <Button
          type="button"
          size="sm"
          variant={drawing ? "secondary" : "outline"}
          onClick={onStartDrawing}
          disabled={disabled}
          className="rounded-md"
        >
          <PencilSimple />
          {t("ocr.useManualRegion")}
        </Button>
      </div>
      <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
        {regions.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("ocr.noText")}</p>
        ) : null}
        <TooltipProvider delayDuration={250}>
          {regions.map((region) => (
            <div
              key={region.id}
              className={cn(
                "flex min-h-10 items-center gap-2 rounded-md border px-2",
                selectedRegionId === region.id
                  ? "border-primary/60 bg-primary/10"
                  : "border-border",
              )}
            >
              <button
                type="button"
                className="min-w-0 flex-1 py-1 text-left"
                onClick={() => onSelectRegion(region)}
                disabled={disabled}
              >
                <span className="block truncate text-sm">
                  {region.text || t("form.unavailable")}
                </span>
                <span className="block text-muted-foreground text-[11px]">
                  {t("form.confidence")}: {region.confidence ?? t("form.unavailable")}
                </span>
              </button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 rounded-md"
                    onClick={() => onRemoveRegion(region.id)}
                    disabled={disabled}
                  >
                    <Trash />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("tooltips.deleteRegion")}</TooltipContent>
              </Tooltip>
            </div>
          ))}
        </TooltipProvider>
      </div>

      <div className="space-y-3 border-border border-t pt-4">
        <div className="space-y-1.5">
          <label htmlFor="edit-text-lab-source" className="font-medium text-sm">
            {t("form.sourceText")}
          </label>
          <Input
            id="edit-text-lab-source"
            value={sourceText}
            onChange={(event) => onSourceTextChange(event.target.value)}
            placeholder={t("form.sourceTextPlaceholder")}
            disabled={disabled}
            className="h-10 rounded-md"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="edit-text-lab-replacement" className="font-medium text-sm">
            {t("form.replacementText")}
          </label>
          <Input
            id="edit-text-lab-replacement"
            value={replacementText}
            onChange={(event) => onReplacementTextChange(event.target.value)}
            placeholder={t("form.replacementTextPlaceholder")}
            disabled={disabled}
            className="h-10 rounded-md"
          />
        </div>
        <div className="text-muted-foreground text-xs">
          {selected ? t("ocr.selectedRegion") : t("form.regionHint")}
        </div>
      </div>
    </section>
  );
}
