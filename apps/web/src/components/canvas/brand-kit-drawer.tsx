import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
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

function splitLines(value: string) {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

function joinLines(values: string[] | undefined) {
  return (values ?? []).join("\n");
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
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

        <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5">
          <section className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {t("brandSetup.sections.identity")}
            </h3>
            <Field label={t("brandSetup.fields.name")}>
              <Input
                value={draft.identity.name}
                onChange={(event) =>
                  updateDraft((current) => ({
                    ...current,
                    identity: { ...current.identity, name: event.target.value },
                  }))
                }
              />
            </Field>
            <Field label={t("brandSetup.fields.positioning")}>
              <Textarea
                value={draft.identity.positioning}
                onChange={(event) =>
                  updateDraft((current) => ({
                    ...current,
                    identity: { ...current.identity, positioning: event.target.value },
                  }))
                }
              />
            </Field>
            <Field label={t("brandSetup.fields.audience")}>
              <Input
                value={draft.identity.audience ?? ""}
                onChange={(event) =>
                  updateDraft((current) => ({
                    ...current,
                    identity: { ...current.identity, audience: event.target.value },
                  }))
                }
              />
            </Field>
          </section>

          <section className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {t("brandSetup.sections.visual")}
            </h3>
            <Field label={t("brandSetup.fields.keywords")}>
              <Textarea
                value={joinLines(draft.visualDirection.keywords)}
                onChange={(event) =>
                  updateDraft((current) => ({
                    ...current,
                    visualDirection: {
                      ...current.visualDirection,
                      keywords: splitLines(event.target.value),
                    },
                  }))
                }
              />
            </Field>
            <Field label={t("brandSetup.fields.styleSummary")}>
              <Textarea
                value={draft.visualDirection.styleSummary}
                onChange={(event) =>
                  updateDraft((current) => ({
                    ...current,
                    visualDirection: {
                      ...current.visualDirection,
                      styleSummary: event.target.value,
                    },
                  }))
                }
              />
            </Field>
          </section>

          <section className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {t("brandSetup.sections.system")}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("brandSetup.fields.primaryColor")}>
                <Input
                  value={draft.visualDirection.primaryColors[0]?.hex ?? ""}
                  placeholder="#F8F5EF"
                  onChange={(event) =>
                    updateDraft((current) => ({
                      ...current,
                      visualDirection: {
                        ...current.visualDirection,
                        primaryColors: [{ hex: event.target.value }],
                      },
                    }))
                  }
                />
              </Field>
              <Field label={t("brandSetup.fields.secondaryColor")}>
                <Input
                  value={draft.visualDirection.secondaryColors[0]?.hex ?? ""}
                  placeholder="#9EB7AA"
                  onChange={(event) =>
                    updateDraft((current) => ({
                      ...current,
                      visualDirection: {
                        ...current.visualDirection,
                        secondaryColors: [{ hex: event.target.value }],
                      },
                    }))
                  }
                />
              </Field>
            </div>
            <Field label={t("brandSetup.fields.typography")}>
              <Textarea
                value={draft.visualDirection.typography.personality}
                onChange={(event) =>
                  updateDraft((current) => ({
                    ...current,
                    visualDirection: {
                      ...current.visualDirection,
                      typography: {
                        ...current.visualDirection.typography,
                        personality: event.target.value,
                      },
                    },
                  }))
                }
              />
            </Field>
          </section>

          <section className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {t("brandSetup.sections.constraints")}
            </h3>
            <Field label={t("brandSetup.fields.mustUse")}>
              <Textarea
                value={joinLines(draft.constraints.mustUse)}
                onChange={(event) =>
                  updateDraft((current) => ({
                    ...current,
                    constraints: {
                      ...current.constraints,
                      mustUse: splitLines(event.target.value),
                    },
                  }))
                }
              />
            </Field>
            <Field label={t("brandSetup.fields.avoid")}>
              <Textarea
                value={joinLines(draft.constraints.avoid)}
                onChange={(event) =>
                  updateDraft((current) => ({
                    ...current,
                    constraints: { ...current.constraints, avoid: splitLines(event.target.value) },
                  }))
                }
              />
            </Field>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {t("brandSetup.drawer.agentSection")}
              </h3>
              <Button type="button" variant="secondary" size="sm" onClick={applySuggestedSummary}>
                {t("brandSetup.agent.applySummary")}
              </Button>
            </div>
            <Field label={t("brandSetup.fields.promptPrefix")}>
              <Textarea
                value={draft.agentSummary.promptPrefix}
                onChange={(event) =>
                  updateDraft((current) => ({
                    ...current,
                    agentSummary: {
                      ...current.agentSummary,
                      promptPrefix: event.target.value,
                      updatedAt: new Date().toISOString(),
                    },
                  }))
                }
              />
            </Field>
            <Field label={t("brandSetup.fields.referenceStrategy")}>
              <Textarea
                value={draft.agentSummary.referenceStrategy}
                onChange={(event) =>
                  updateDraft((current) => ({
                    ...current,
                    agentSummary: {
                      ...current.agentSummary,
                      referenceStrategy: event.target.value,
                      updatedAt: new Date().toISOString(),
                    },
                  }))
                }
              />
            </Field>
          </section>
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
