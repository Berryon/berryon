import { ArrowLeftIcon, FilePdfIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import type { BrandBrief, BrandManualParseResponse } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import { BrandBriefForm } from "@/components/brand-kit/brand-brief-form";
import { BerryonLoader, Skeleton } from "@/components/common/berryon-loader";
import { AppContentShell } from "@/components/layout/app-content-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { env } from "@/env";
import {
  useBindBrandKit,
  useBrandKit,
  useCreateBrandKit,
  useParseBrandManual,
  useUpdateBrandKit,
} from "@/hooks/use-brand-brief";
import { applyBrandKitExtraction } from "@/lib/brand-brief";
import { withOccurrenceKeys } from "@/lib/list-keys";
import { getBrandKitRoute, getCanvasRoute, ROUTES } from "@/lib/routes";
import { SITE_BASE_URL } from "@/site/lib/routes";
import {
  BRAND_KIT_EXAMPLE_ID,
  createBrandKitEditorBrief,
  createBrandKitExampleBrief,
  prepareBrandKitContent,
} from "./model";

function ManualImportPanel({
  draft,
  onChange,
}: {
  draft: BrandBrief;
  onChange: (next: BrandBrief) => void;
}) {
  const { t, i18n } = useTranslation("brandKits");
  const parseBrandManual = useParseBrandManual();
  const [preview, setPreview] = useState<BrandManualParseResponse | null>(null);
  let uploadLabel = t("manual.upload");
  if (parseBrandManual.isPending) {
    uploadLabel = t("manual.parsing");
  } else if (preview) {
    uploadLabel = t("manual.replace");
  }

  const handleUpload = async (file: File) => {
    try {
      const result = await parseBrandManual.mutateAsync({
        file,
        locale: i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en",
      });
      setPreview(result);
      toast.success(t("manual.ready"));
    } catch {
      toast.error(t("manual.parseFailed"));
    }
  };

  const applyPreview = () => {
    if (!preview) return;
    onChange(applyBrandKitExtraction(draft, preview.brandKit));
    setPreview(null);
    toast.success(t("manual.applied"));
  };

  return (
    <aside className="h-fit rounded-lg border border-border bg-card p-4 lg:sticky lg:top-6">
      <div className="flex items-center gap-2">
        <FilePdfIcon className="h-4 w-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold text-foreground">{t("manual.title")}</h2>
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("manual.description")}</p>

      <Input
        id="brand-kit-manual"
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        disabled={parseBrandManual.isPending}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void handleUpload(file);
        }}
      />
      <Button asChild variant="outline" size="sm" className="mt-4 h-9 w-full rounded-full">
        <label htmlFor="brand-kit-manual">
          {parseBrandManual.isPending ? (
            <BerryonLoader size="inline" />
          ) : (
            <UploadSimpleIcon className="h-4 w-4" />
          )}
          {uploadLabel}
        </label>
      </Button>

      {preview ? (
        <div className="mt-4 space-y-3 border-t border-border/70 pt-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {t("manual.preview")}
            </p>
            <p className="mt-1 text-sm font-medium text-foreground">
              {preview.brandKit.brandName || t("manual.noBrandName")}
            </p>
          </div>

          <div className="flex min-h-5 flex-wrap gap-1.5">
            {withOccurrenceKeys(
              [...preview.brandKit.primaryColors, ...preview.brandKit.supportingColors],
              (color) => color.hex,
            ).map(({ item: color, key }) => (
              <span
                key={key}
                className="h-5 w-5 rounded-full border border-border"
                style={{ backgroundColor: color.hex }}
                title={color.name || color.hex}
              />
            ))}
            {preview.brandKit.primaryColors.length === 0 &&
            preview.brandKit.supportingColors.length === 0 ? (
              <span className="text-xs text-muted-foreground">{t("manual.noColors")}</span>
            ) : null}
          </div>

          {preview.brandKit.guidelineText ? (
            <p className="line-clamp-5 whitespace-pre-wrap text-xs leading-5 text-muted-foreground">
              {preview.brandKit.guidelineText}
            </p>
          ) : null}

          {preview.warnings.length > 0 ? (
            <div className="text-xs leading-5 text-muted-foreground">
              <p className="font-medium text-foreground">{t("manual.warnings")}</p>
              {preview.warnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </div>
          ) : null}

          <div className="flex gap-2">
            <Button type="button" size="sm" className="rounded-full" onClick={applyPreview}>
              {t("manual.apply")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="rounded-full"
              onClick={() => setPreview(null)}
            >
              {t("manual.discard")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex items-center gap-3 text-[11px] text-muted-foreground">
          <span className="h-px flex-1 bg-border/70" />
          {t("manual.orManual")}
          <span className="h-px flex-1 bg-border/70" />
        </div>
      )}
    </aside>
  );
}

export function BrandKitEditorPage() {
  const { brandKitId } = useParams<{ brandKitId: string }>();
  const [searchParams] = useSearchParams();
  const projectId = searchParams.get("projectId") || undefined;
  const navigate = useNavigate();
  const { t } = useTranslation("brandKits");
  const isCreating = !brandKitId;
  const isExample = isCreating && searchParams.get("template") === BRAND_KIT_EXAMPLE_ID;
  const showManualImport = isCreating && !isExample && !env.VITE_DESKTOP_MODE;
  const { data: brandKit, isLoading, isError, refetch } = useBrandKit(brandKitId);
  const createBrandKit = useCreateBrandKit();
  const updateBrandKit = useUpdateBrandKit();
  const bindBrandKit = useBindBrandKit();
  const [draft, setDraft] = useState<BrandBrief>(() => {
    if (!isExample) return createBrandKitEditorBrief();

    return createBrandKitExampleBrief(
      {
        positioning: t("example.content.positioning"),
        audience: t("example.content.audience"),
        styleSummary: t("example.content.styleSummary"),
        logoNote: t("example.content.logoNote"),
        referenceNote: t("example.content.referenceNote"),
        tone: [
          t("example.content.tone.precise"),
          t("example.content.tone.quiet"),
          t("example.content.tone.confident"),
        ],
      },
      typeof window === "undefined" ? SITE_BASE_URL : window.location.origin,
    );
  });
  const initializedKitRef = useRef<string | null>(null);
  const backRoute = projectId ? getCanvasRoute(projectId) : ROUTES.BRAND_KITS;

  useEffect(() => {
    if (!brandKit || initializedKitRef.current === brandKit.id) return;
    initializedKitRef.current = brandKit.id;
    setDraft(createBrandKitEditorBrief(brandKit));
  }, [brandKit]);

  const isSaving = createBrandKit.isPending || updateBrandKit.isPending || bindBrandKit.isPending;
  let eyebrow = t("editor.editEyebrow");
  let title = t("editor.editTitle", { name: brandKit?.name ?? draft.identity.name });
  let description = t("editor.editDescription");
  let saveLabel = t("editor.save");
  if (isCreating) {
    eyebrow = t("editor.createEyebrow");
    title = t("editor.createTitle");
    description = t(
      env.VITE_DESKTOP_MODE ? "editor.createFormDescription" : "editor.createDescription",
    );
  }
  if (isExample) {
    eyebrow = t("editor.exampleEyebrow");
    title = t("editor.exampleTitle", { name: draft.identity.name });
    description = t("editor.exampleDescription");
    saveLabel = t("editor.exampleSave");
  }

  const handleSave = async () => {
    const content = prepareBrandKitContent(draft);
    if (!content) {
      toast.error(t("editor.invalid"));
      return;
    }

    try {
      if (brandKitId) {
        await updateBrandKit.mutateAsync({ brandKitId, content });
        return;
      }

      const created = await createBrandKit.mutateAsync({ content });
      if (!projectId) {
        navigate(getBrandKitRoute(created.id), { replace: true });
        return;
      }

      try {
        await bindBrandKit.mutateAsync({ projectId, brandKitId: created.id });
        navigate(getCanvasRoute(projectId), { replace: true });
      } catch {
        toast.error(t("editor.bindFailed"));
        // The Brand Kit is safe. Continue as an edit flow so retrying cannot duplicate it.
        navigate(getBrandKitRoute(created.id), { replace: true });
      }
    } catch {
      toast.error(t("editor.saveFailed"));
    }
  };

  if (!isCreating && isLoading) {
    return (
      <AppContentShell>
        <section aria-busy="true" aria-label={t("editor.loading")}>
          <div className="space-y-3 border-b border-border pb-6">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-9 w-64" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <div className="mx-auto max-w-5xl space-y-5 py-6">
            <Skeleton className="h-20" />
            <Skeleton className="h-40" />
            <Skeleton className="h-28" />
          </div>
        </section>
      </AppContentShell>
    );
  }

  if (!isCreating && isError) {
    return (
      <AppContentShell>
        <div className="flex min-h-80 flex-col items-center justify-center text-center">
          <p className="text-sm font-medium text-foreground">{t("editor.loadError")}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4 rounded-full"
            onClick={() => void refetch()}
          >
            {t("page.retry")}
          </Button>
        </div>
      </AppContentShell>
    );
  }

  return (
    <AppContentShell maxWidth="wide">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-border/70 pb-6">
        <div className="min-w-0 max-w-3xl">
          <Button asChild variant="ghost" size="sm" className="-ml-3 h-8 rounded-full px-3">
            <Link to={backRoute}>
              <ArrowLeftIcon className="h-4 w-4" />
              {t("editor.back")}
            </Link>
          </Button>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {eyebrow}
          </p>
          <h1 className="mt-2 truncate text-3xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
        </div>
        <Button
          type="button"
          className="h-9 rounded-full px-5"
          disabled={isSaving}
          onClick={() => void handleSave()}
        >
          <span className="inline-grid place-items-center">
            <span
              className="col-start-1 row-start-1"
              style={{ visibility: isSaving ? "hidden" : "visible" }}
            >
              {saveLabel}
            </span>
            <span
              className="col-start-1 row-start-1 inline-flex items-center gap-2"
              style={{ visibility: isSaving ? "visible" : "hidden" }}
            >
              {isSaving ? <BerryonLoader size="inline" /> : <span className="size-4" />}
              {t("editor.saving")}
            </span>
          </span>
        </Button>
      </header>

      <main
        className={
          showManualImport
            ? "grid gap-5 py-6 lg:grid-cols-[minmax(0,1fr)_320px]"
            : "mx-auto max-w-5xl py-6"
        }
      >
        <BrandBriefForm brief={draft} onChange={setDraft} />
        {showManualImport ? <ManualImportPanel draft={draft} onChange={setDraft} /> : null}
      </main>
    </AppContentShell>
  );
}
