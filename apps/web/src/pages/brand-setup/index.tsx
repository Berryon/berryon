import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useBrandBrief, useSaveBrandBrief } from "@/hooks/use-brand-brief";
import { useProject } from "@/hooks/use-projects";
import {
  buildPromptPrefix,
  buildReferenceStrategy,
  createDraftBrandBrief,
  normalizeBrandBrief,
} from "@/lib/brand-brief";
import { getCanvasRoute } from "@/lib/routes";
import { ArrowRightIcon, SparkleIcon } from "@phosphor-icons/react";
import type { BrandBrief } from "@repo/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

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

function toEditableBrief(brief: BrandBrief | null, projectId: string) {
  return brief ?? createDraftBrandBrief(projectId);
}

export function BrandSetupPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation("canvas");
  const { data: project, isLoading: isProjectLoading } = useProject(projectId);
  const { data: briefData, isLoading: isBriefLoading } = useBrandBrief(projectId);
  const saveBrandBrief = useSaveBrandBrief();
  const initializedRef = useRef(false);
  const [brief, setBrief] = useState<BrandBrief>(() => createDraftBrandBrief(projectId));

  useEffect(() => {
    if (!projectId || initializedRef.current || isBriefLoading) return;
    initializedRef.current = true;
    const nextBrief = toEditableBrief(briefData?.brief ?? null, projectId);
    setBrief(nextBrief);
    if (!briefData?.exists) {
      saveBrandBrief.mutate({ projectId, brief: nextBrief });
    }
  }, [briefData, isBriefLoading, projectId, saveBrandBrief]);

  const suggestedSummary = useMemo(() => {
    return {
      promptPrefix: buildPromptPrefix(brief),
      referenceStrategy: buildReferenceStrategy(brief),
    };
  }, [brief]);

  const updateBrief = (updater: (current: BrandBrief) => BrandBrief) => {
    setBrief((current) => updater(current));
  };

  const applySuggestedSummary = () => {
    updateBrief((current) => ({
      ...current,
      agentSummary: {
        promptPrefix: suggestedSummary.promptPrefix,
        referenceStrategy: suggestedSummary.referenceStrategy,
        updatedAt: new Date().toISOString(),
      },
    }));
  };

  const handleSaveReady = async () => {
    const readyBrief = normalizeBrandBrief({ ...brief, status: "ready" });
    if (!readyBrief) {
      toast.error(t("brandSetup.invalid"));
      return;
    }
    await saveBrandBrief.mutateAsync({ projectId, brief: readyBrief });
    navigate(getCanvasRoute(projectId));
  };

  if (isProjectLoading || isBriefLoading || !project) {
    return (
      <div className="flex h-screen items-center justify-center text-muted-foreground">
        {t("brandSetup.loading")}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/80 bg-background/90 px-6 py-4 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {t("brandSetup.eyebrow")}
            </p>
            <h1 className="mt-1 text-xl font-semibold">{project.name}</h1>
          </div>
          <Button onClick={handleSaveReady} disabled={saveBrandBrief.isPending}>
            {t("brandSetup.enterCanvas")}
            <ArrowRightIcon className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-5 px-6 py-6 lg:grid-cols-[1fr_360px]">
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.identity")}</h2>
            <div className="space-y-4">
              <Field label={t("brandSetup.fields.name")}>
                <Input
                  value={brief.identity.name}
                  onChange={(event) =>
                    updateBrief((current) => ({
                      ...current,
                      identity: { ...current.identity, name: event.target.value },
                    }))
                  }
                />
              </Field>
              <Field label={t("brandSetup.fields.positioning")}>
                <Textarea
                  value={brief.identity.positioning}
                  onChange={(event) =>
                    updateBrief((current) => ({
                      ...current,
                      identity: { ...current.identity, positioning: event.target.value },
                    }))
                  }
                />
              </Field>
              <Field label={t("brandSetup.fields.audience")}>
                <Input
                  value={brief.identity.audience ?? ""}
                  onChange={(event) =>
                    updateBrief((current) => ({
                      ...current,
                      identity: { ...current.identity, audience: event.target.value },
                    }))
                  }
                />
              </Field>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.visual")}</h2>
            <div className="space-y-4">
              <Field label={t("brandSetup.fields.keywords")}>
                <Textarea
                  value={joinLines(brief.visualDirection.keywords)}
                  onChange={(event) =>
                    updateBrief((current) => ({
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
                  value={brief.visualDirection.styleSummary}
                  onChange={(event) =>
                    updateBrief((current) => ({
                      ...current,
                      visualDirection: {
                        ...current.visualDirection,
                        styleSummary: event.target.value,
                      },
                    }))
                  }
                />
              </Field>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.system")}</h2>
            <div className="space-y-4">
              <Field label={t("brandSetup.fields.primaryColor")}>
                <Input
                  value={brief.visualDirection.primaryColors[0]?.hex ?? ""}
                  placeholder="#F8F5EF"
                  onChange={(event) =>
                    updateBrief((current) => ({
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
                  value={brief.visualDirection.secondaryColors[0]?.hex ?? ""}
                  placeholder="#9EB7AA"
                  onChange={(event) =>
                    updateBrief((current) => ({
                      ...current,
                      visualDirection: {
                        ...current.visualDirection,
                        secondaryColors: [{ hex: event.target.value }],
                      },
                    }))
                  }
                />
              </Field>
              <Field label={t("brandSetup.fields.typography")}>
                <Textarea
                  value={brief.visualDirection.typography.personality}
                  onChange={(event) =>
                    updateBrief((current) => ({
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
            </div>
          </div>

          <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.constraints")}</h2>
            <div className="space-y-4">
              <Field label={t("brandSetup.fields.mustUse")}>
                <Textarea
                  value={joinLines(brief.constraints.mustUse)}
                  onChange={(event) =>
                    updateBrief((current) => ({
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
                  value={joinLines(brief.constraints.avoid)}
                  onChange={(event) =>
                    updateBrief((current) => ({
                      ...current,
                      constraints: {
                        ...current.constraints,
                        avoid: splitLines(event.target.value),
                      },
                    }))
                  }
                />
              </Field>
            </div>
          </div>
        </section>

        <aside className="rounded-lg border border-border bg-card p-4">
          <div className="mb-4 flex items-center gap-2">
            <SparkleIcon className="h-4 w-4" />
            <h2 className="text-sm font-semibold">{t("brandSetup.agent.title")}</h2>
          </div>
          <p className="text-sm leading-6 text-muted-foreground">
            {t("brandSetup.agent.description")}
          </p>
          <Button className="mt-4 w-full" variant="secondary" onClick={applySuggestedSummary}>
            {t("brandSetup.agent.applySummary")}
          </Button>
          <div className="mt-4 space-y-3">
            <Field label={t("brandSetup.fields.promptPrefix")}>
              <Textarea
                value={brief.agentSummary.promptPrefix}
                onChange={(event) =>
                  updateBrief((current) => ({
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
                value={brief.agentSummary.referenceStrategy}
                onChange={(event) =>
                  updateBrief((current) => ({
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
          </div>
        </aside>
      </main>
    </div>
  );
}
