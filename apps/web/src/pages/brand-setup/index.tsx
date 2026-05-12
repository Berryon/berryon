import { BrandBriefForm } from "@/components/brand-kit/brand-brief-form";
import { Button } from "@/components/ui/button";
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

function toEditableBrief(brief: BrandBrief | null, projectId: string) {
  return brief ?? createDraftBrandBrief(projectId);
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
        ...current.agentSummary,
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
        <BrandBriefForm
          brief={brief}
          onChange={updateBrief}
          onApplySuggestedSummary={applySuggestedSummary}
          showAgentSummary={false}
        />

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
            <Field label={t("brandSetup.fields.negativePrompt")}>
              <Textarea
                value={brief.agentSummary.negativePrompt}
                onChange={(event) =>
                  updateBrief((current) => ({
                    ...current,
                    agentSummary: {
                      ...current.agentSummary,
                      negativePrompt: event.target.value,
                      updatedAt: new Date().toISOString(),
                    },
                  }))
                }
              />
            </Field>
            <Field label={t("brandSetup.fields.missingInfoPolicy")}>
              <Textarea
                value={brief.agentSummary.missingInfoPolicy}
                onChange={(event) =>
                  updateBrief((current) => ({
                    ...current,
                    agentSummary: {
                      ...current.agentSummary,
                      missingInfoPolicy: event.target.value,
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
