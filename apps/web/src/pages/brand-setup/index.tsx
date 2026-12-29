import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  PlusIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import type { BrandBrief, BrandManualParseResponse } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { BrandBriefForm } from "@/components/brand-kit/brand-brief-form";
import { Skeleton } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { env } from "@/env";
import {
  useBindBrandKit,
  useBrandBrief,
  useBrandKits,
  useParseBrandManual,
  useSaveBrandBrief,
} from "@/hooks/use-brand-brief";
import { useProject } from "@/hooks/use-projects";
import { formatDate } from "@/i18n/format";
import {
  applyBrandKitExtraction,
  createDraftBrandBrief,
  normalizeBrandBrief,
} from "@/lib/brand-brief";
import { withOccurrenceKeys } from "@/lib/list-keys";
import { getCanvasRoute } from "@/lib/routes";
import { cn } from "@/lib/utils";

function toEditableBrief(brief: BrandBrief | null, projectId: string) {
  return brief ?? createDraftBrandBrief(projectId);
}

export function BrandSetupPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  return <BrandSetupContent key={projectId} projectId={projectId} />;
}

function BrandSetupContent({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation("canvas");
  const projectQuery = useProject(projectId);
  const project = projectQuery.data;
  const briefQuery = useBrandBrief(projectId);
  const briefData = briefQuery.data;
  const kitsQuery = useBrandKits();
  const brandKits = kitsQuery.data ?? [];
  const bindBrandKit = useBindBrandKit();
  const saveBrandBrief = useSaveBrandBrief();
  const parseBrandManual = useParseBrandManual();
  const initializedRef = useRef(false);
  const [mode, setMode] = useState<"library" | "create">("library");
  const [selectedBrandKitId, setSelectedBrandKitId] = useState<string | null>(null);
  const [brief, setBrief] = useState<BrandBrief>(() => createDraftBrandBrief(projectId));
  const [manualPreview, setManualPreview] = useState<BrandManualParseResponse | null>(null);

  useEffect(() => {
    if (!projectId || initializedRef.current || !briefData) return;
    initializedRef.current = true;
    const nextBrief = toEditableBrief(briefData.brief, projectId);
    setBrief(nextBrief);
    setSelectedBrandKitId(nextBrief.brandKitId ?? null);
    setMode(nextBrief.status === "draft" ? "create" : "library");
  }, [briefData, projectId]);

  useEffect(() => {
    if (selectedBrandKitId || brandKits.length === 0) return;
    const firstReadyKit = brandKits.find((kit) => kit.status === "ready");
    setSelectedBrandKitId(firstReadyKit?.id ?? null);
  }, [brandKits, selectedBrandKitId]);

  const updateBrief = (updater: (current: BrandBrief) => BrandBrief) => {
    setBrief((current) => updater(current));
  };

  const handleManualUpload = async (file: File) => {
    try {
      const locale = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
      const result = await parseBrandManual.mutateAsync({ projectId, file, locale });
      setManualPreview(result);
      toast.success(t("brandSetup.manual.ready"));
    } catch {
      // The shared API client already shows the request error.
    }
  };

  const applyManualPreview = () => {
    if (!manualPreview) return;
    updateBrief((current) => applyBrandKitExtraction(current, manualPreview.brandKit));
    setManualPreview(null);
    toast.success(t("brandSetup.manual.applied"));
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

  const handleBindExisting = async () => {
    if (!selectedBrandKitId) return;
    await bindBrandKit.mutateAsync({ projectId, brandKitId: selectedBrandKitId });
    toast.success(t("brandSetup.library.bindSuccess"));
    navigate(getCanvasRoute(projectId));
  };

  const handleCreateNew = () => {
    setBrief(createDraftBrandBrief(projectId));
    setManualPreview(null);
    setMode("create");
  };

  const loadingCards = (
    <div
      role="status"
      aria-busy="true"
      aria-label={t("common:status.loading")}
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
    >
      {["first", "second", "third"].map((slot) => (
        <Skeleton key={slot} className="h-40 rounded-xl" />
      ))}
    </div>
  );
  const loadError = (retry: () => void) => (
    <div role="alert" className="space-y-4 rounded-xl border border-border p-10 text-center">
      <p>{t("common:errors.unexpected")}</p>
      <Button variant="outline" onClick={retry}>
        {t("common:actions.retry")}
      </Button>
    </div>
  );

  if (!project || !briefData) {
    const failed = (!project && !projectQuery.isPending) || (!briefData && !briefQuery.isPending);
    return (
      <main className="mx-auto max-w-5xl space-y-6 px-6 py-8">
        <h1 className="text-xl font-semibold">{t("brandSetup.eyebrow")}</h1>
        {failed
          ? loadError(() => {
              if (!project) void projectQuery.refetch();
              if (!briefData) void briefQuery.refetch();
            })
          : loadingCards}
      </main>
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
          {mode === "library" ? (
            <Button
              onClick={handleBindExisting}
              disabled={
                !brandKits.some((kit) => kit.id === selectedBrandKitId) || bindBrandKit.isPending
              }
            >
              {t("brandSetup.library.bindAndEnter")}
              <ArrowRightIcon className="ml-2 h-4 w-4" />
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setMode("library")}>
                <ArrowLeftIcon className="mr-2 h-4 w-4" />
                {t("brandSetup.library.back")}
              </Button>
              <Button onClick={handleSaveReady} disabled={saveBrandBrief.isPending}>
                {t("brandSetup.library.createAndEnter")}
                <ArrowRightIcon className="ml-2 h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </header>

      {mode === "library" ? (
        <main className="mx-auto max-w-5xl px-6 py-8">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">{t("brandSetup.library.title")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("brandSetup.library.description")}
              </p>
            </div>
            <Button variant="outline" onClick={handleCreateNew}>
              <PlusIcon className="mr-2 h-4 w-4" />
              {t("brandSetup.library.createNew")}
            </Button>
          </div>

          {kitsQuery.isPending && loadingCards}
          {kitsQuery.isLoadingError && loadError(() => void kitsQuery.refetch())}
          {brandKits.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {brandKits.map((kit) => {
                const selected = kit.id === selectedBrandKitId;
                return (
                  <button
                    key={kit.id}
                    type="button"
                    onClick={() => setSelectedBrandKitId(kit.id)}
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      selected
                        ? "border-foreground bg-accent"
                        : "border-border bg-card hover:bg-accent/60"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{kit.name}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatDate(
                            kit.updatedAt,
                            i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en",
                          )}
                        </p>
                      </div>
                      {selected ? (
                        <CheckCircleIcon className="h-5 w-5 shrink-0" weight="fill" />
                      ) : null}
                    </div>
                    <div className="mt-4 flex min-h-5 items-center gap-1.5">
                      {kit.primaryColors.slice(0, 5).map((color) => (
                        <span
                          key={color.hex}
                          className="h-5 w-5 rounded-full border border-border"
                          style={{ backgroundColor: color.hex }}
                          title={color.name || color.hex}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {kitsQuery.data?.length === 0 && (
            <div className="rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
              <p className="text-sm font-medium">{t("brandSetup.library.emptyTitle")}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {t(
                  env.VITE_DESKTOP_MODE
                    ? "brandSetup.library.emptyFormDescription"
                    : "brandSetup.library.emptyDescription",
                )}
              </p>
              <Button className="mt-5" onClick={handleCreateNew}>
                <PlusIcon className="mr-2 h-4 w-4" />
                {t("brandSetup.library.createNew")}
              </Button>
            </div>
          )}
        </main>
      ) : (
        <main
          className={cn(
            "mx-auto grid max-w-7xl gap-5 px-6 py-6",
            !env.VITE_DESKTOP_MODE && "lg:grid-cols-[1fr_360px]",
          )}
        >
          <BrandBriefForm brief={brief} onChange={updateBrief} />

          {env.VITE_DESKTOP_MODE ? null : (
            <aside className="rounded-lg border border-border bg-card p-4">
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <UploadSimpleIcon className="h-4 w-4" />
                  <h2 className="text-sm font-semibold">{t("brandSetup.manual.title")}</h2>
                </div>
                <p className="text-sm leading-6 text-muted-foreground">
                  {t("brandSetup.manual.description")}
                </p>
                <Label className="mt-4 block text-xs font-medium text-muted-foreground">
                  {t("brandSetup.manual.upload")}
                </Label>
                <Input
                  className="mt-2 bg-background"
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={parseBrandManual.isPending}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void handleManualUpload(file);
                  }}
                />
                {parseBrandManual.isPending ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    {t("brandSetup.manual.parsing")}
                  </p>
                ) : null}

                {manualPreview ? (
                  <div className="mt-4 space-y-3 rounded-lg border border-border bg-background p-3">
                    <p className="text-xs font-semibold">{t("brandSetup.manual.preview")}</p>
                    <p className="text-sm font-medium">
                      {manualPreview.brandKit.brandName || t("brandSetup.manual.noBrandName")}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {withOccurrenceKeys(
                        [
                          ...manualPreview.brandKit.primaryColors,
                          ...manualPreview.brandKit.supportingColors,
                        ],
                        (color) => color.hex,
                      ).map(({ item: color, key }) => (
                        <span
                          key={key}
                          className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs"
                        >
                          <span
                            className="h-3 w-3 rounded-sm border border-border"
                            style={{ backgroundColor: color.hex }}
                          />
                          {color.hex}
                        </span>
                      ))}
                      {manualPreview.brandKit.primaryColors.length === 0 &&
                      manualPreview.brandKit.supportingColors.length === 0 ? (
                        <span className="text-xs text-muted-foreground">
                          {t("brandSetup.manual.noColors")}
                        </span>
                      ) : null}
                    </div>
                    {manualPreview.brandKit.guidelineText ? (
                      <p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-xs leading-5 text-muted-foreground">
                        {manualPreview.brandKit.guidelineText}
                      </p>
                    ) : null}
                    {manualPreview.warnings.length > 0 ? (
                      <div className="text-xs text-muted-foreground">
                        <p className="font-medium">{t("brandSetup.manual.warningTitle")}</p>
                        {manualPreview.warnings.map((warning) => (
                          <p key={warning}>{warning}</p>
                        ))}
                      </div>
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      {t("brandSetup.manual.replaceNotice")}
                    </p>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={applyManualPreview}>
                        {t("brandSetup.manual.apply")}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setManualPreview(null)}>
                        {t("brandSetup.manual.discard")}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            </aside>
          )}
        </main>
      )}
    </div>
  );
}
