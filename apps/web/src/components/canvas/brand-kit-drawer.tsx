import { BrandBriefForm } from "@/components/brand-kit/brand-brief-form";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useSaveBrandBrief } from "@/hooks/use-brand-brief";
import { buildPromptPrefix, buildReferenceStrategy, normalizeBrandBrief } from "@/lib/brand-brief";
import type { BrandBrief } from "@repo/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

type ReadyBrandBrief = BrandBrief & { status: "ready" };

interface BrandKitDrawerProps {
  brandBrief: ReadyBrandBrief | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function preventHorizontalSwipe(event: React.WheelEvent) {
  if (event.deltaX > 0) {
    event.preventDefault();
  }
}

export function BrandKitDrawer({ brandBrief, open, onOpenChange }: BrandKitDrawerProps) {
  const { t } = useTranslation("canvas");
  const saveBrandBrief = useSaveBrandBrief();
  const [draft, setDraft] = useState<ReadyBrandBrief | null>(brandBrief);

  useEffect(() => {
    if (open) {
      setDraft(brandBrief);
    }
  }, [brandBrief, open]);

  if (!brandBrief || !draft) return null;

  const updateDraft = (updater: (current: ReadyBrandBrief) => ReadyBrandBrief) => {
    setDraft((current) => (current ? updater(current) : current));
  };

  const applySuggestedSummary = () => {
    updateDraft((current) => ({
      ...current,
      agentSummary: {
        ...current.agentSummary,
        promptPrefix: buildPromptPrefix(current),
        referenceStrategy: buildReferenceStrategy(current),
        updatedAt: new Date().toISOString(),
      },
    }));
  };

  const handleSave = async () => {
    const nextBrief = normalizeBrandBrief({
      ...draft,
      status: "ready",
      agentSummary: {
        ...draft.agentSummary,
        updatedAt: new Date().toISOString(),
      },
    });

    if (!nextBrief || nextBrief.status !== "ready") {
      toast.error(t("brandSetup.invalid"));
      return;
    }

    await saveBrandBrief.mutateAsync({ projectId: nextBrief.projectId, brief: nextBrief });
    toast.success(t("brandSetup.drawer.saveSuccess"));
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        onWheelCapture={preventHorizontalSwipe}
        className="z-[500] flex w-[420px] max-w-[calc(100vw-1rem)] flex-col overflow-hidden overscroll-contain border-border/80 bg-popover/90 p-0 text-foreground shadow-[0_28px_60px_rgba(0,0,0,0.36)] backdrop-blur-xl sm:max-w-[420px]"
      >
        <SheetHeader className="border-b border-border/80 px-5 py-4 text-left">
          <SheetTitle className="text-base">{t("brandSetup.drawer.title")}</SheetTitle>
          <SheetDescription>{t("brandSetup.drawer.description")}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5">
          <BrandBriefForm
            brief={draft}
            layout="stack"
            onApplySuggestedSummary={applySuggestedSummary}
            onChange={(updater) =>
              updateDraft((current) => ({
                ...updater(current),
                status: "ready",
              }))
            }
          />
        </div>

        <SheetFooter className="border-t border-border/80 px-5 py-4">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("brandSetup.drawer.cancel")}
          </Button>
          <Button type="button" onClick={handleSave} disabled={saveBrandBrief.isPending}>
            {t("brandSetup.drawer.save")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
