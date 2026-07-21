import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { PencilSimple, Trash } from "@phosphor-icons/react";
import type { OcrRegion } from "@repo/shared";
import { useTranslation } from "react-i18next";

export function EditTextLabRegions({
  regions,
  selectedRegionId,
  sourceText,
  replacementText,
  drawing,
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
  disabled: boolean;
  onSelectRegion: (region: OcrRegion) => void;
  onRemoveRegion: (regionId: string) => void;
  onSourceTextChange: (value: string) => void;
  onReplacementTextChange: (value: string) => void;
  onStartDrawing: () => void;
}) {
  const { t } = useTranslation("editTextLab");
  const selected = regions.find((region) => region.id === selectedRegionId) ?? null;

  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-medium text-sm">{t("ocr.title")}</h2>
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
                className="min-w-0 flex-1 truncate text-left text-sm"
                onClick={() => onSelectRegion(region)}
              >
                {region.text || t("form.unavailable")}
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
