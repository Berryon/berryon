import { CheckCircle, Play, SpinnerGap, Stack, WarningCircle } from "@phosphor-icons/react";
import type { EditTextLabPrepareResponse, EditTextLabSample } from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "@/lib/api";
import { prepareEditTextLab, recognizeEditTextLab, runEditTextLab } from "./edit-text-lab-api";
import { EditTextLabInspector } from "./edit-text-lab-inspector";
import { EditTextLabRegions } from "./edit-text-lab-regions";
import { EditTextLabReportPanel } from "./edit-text-lab-report-panel";
import {
  appendAttempt,
  createEmptyEditTextLabState,
  createRunAttempt,
  createSkippedAttempt,
  findGroundTruthMatch,
  getSummaryAttempt,
} from "./edit-text-lab-state";
import {
  clearEditTextLabSession,
  getEditTextLabBrowserStorage,
  loadEditTextLabState,
  saveEditTextLabState,
} from "./edit-text-lab-storage";
import type { EditTextLabSampleId, EditTextLabState } from "./edit-text-lab-types";
import {
  claimAutomaticRecognition,
  createManualEditTextRegion,
  type EditTextLabSampleWorkbench,
  isEditTextLabRunReady,
  makeEditTextLabWorkbench,
  runEditTextLabBatch,
} from "./edit-text-lab-ui";

function getRunErrorKey(error: unknown): string {
  if (!(error instanceof ApiError) || !error.code) return "errors.unknown";
  const keys: Record<string, string> = {
    UNAUTHORIZED: "errors.unauthorized",
    FORBIDDEN: "errors.forbidden",
    NOT_FOUND: "errors.notFound",
    CONFLICT: "errors.expiredRecognition",
    SERVICE_UNAVAILABLE: "errors.serviceUnavailable",
  };
  return keys[error.code] ?? "errors.unknown";
}

export function EditTextLabPage() {
  const { t } = useTranslation("editTextLab");
  const [prepared, setPrepared] = useState<EditTextLabPrepareResponse | null>(null);
  const [selectedSampleId, setSelectedSampleId] = useState<EditTextLabSampleId | null>(null);
  const [workbenches, setWorkbenches] = useState<
    Partial<Record<EditTextLabSampleId, EditTextLabSampleWorkbench>>
  >({});
  const [state, setState] = useState<EditTextLabState>(() => {
    const storage = getEditTextLabBrowserStorage();
    return storage ? loadEditTextLabState(storage) : createEmptyEditTextLabState();
  });
  const stateRef = useRef(state);
  const automaticRecognitionAttempts = useRef(new Set<EditTextLabSampleId>());
  const [busy, setBusy] = useState<"prepare" | "recognize" | "run" | "all" | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
    phase: "recognize" | "run";
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saveState = useCallback((next: EditTextLabState) => {
    stateRef.current = next;
    setState(next);
    const storage = getEditTextLabBrowserStorage();
    if (storage) saveEditTextLabState(next, storage);
  }, []);

  const appendAndSave = useCallback(
    (attempt: Parameters<typeof appendAttempt>[1]) => {
      saveState(appendAttempt(stateRef.current, attempt));
    },
    [saveState],
  );

  const prepare = useCallback(async () => {
    setBusy("prepare");
    setError(null);
    try {
      const next = await prepareEditTextLab();
      automaticRecognitionAttempts.current.clear();
      setPrepared(next);
      setSelectedSampleId((current) => current ?? next.samples[0]?.sampleId ?? null);
      setWorkbenches((current) =>
        Object.fromEntries(
          next.samples.map((sample) => [
            sample.sampleId,
            makeEditTextLabWorkbench(sample, current[sample.sampleId]),
          ]),
        ),
      );
    } catch (reason) {
      setError(getRunErrorKey(reason));
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    void prepare();
  }, [prepare]);

  const samples = prepared?.samples ?? [];
  const selectedSample = samples.find((sample) => sample.sampleId === selectedSampleId) ?? null;
  const workbench = selectedSample
    ? makeEditTextLabWorkbench(selectedSample, workbenches[selectedSample.sampleId])
    : null;

  const updateWorkbench = useCallback(
    (
      sampleId: EditTextLabSampleId,
      update: (current: EditTextLabSampleWorkbench) => EditTextLabSampleWorkbench,
    ) => {
      setWorkbenches((current) => {
        const sample = samples.find((candidate) => candidate.sampleId === sampleId);
        if (!sample) return current;
        return {
          ...current,
          [sampleId]: update(makeEditTextLabWorkbench(sample, current[sampleId])),
        };
      });
    },
    [samples],
  );

  const recognizeSample = useCallback(
    async (sample: EditTextLabSample) => {
      const recognition = await recognizeEditTextLab({ sampleId: sample.sampleId });
      const matchedRegion = findGroundTruthMatch(
        sample.expectedRegion,
        recognition.regions,
      )?.region;
      const selectedRegion = matchedRegion ?? recognition.regions[0] ?? null;
      updateWorkbench(sample.sampleId, (current) => ({
        ...current,
        recognition,
        regions: recognition.regions,
        selectedRegionId: selectedRegion?.id ?? null,
        sourceText: selectedRegion?.text ?? current.sourceText,
        drawing: false,
      }));
      return recognition;
    },
    [updateWorkbench],
  );

  useEffect(() => {
    if (!selectedSample || workbench?.recognition || busy) return;
    if (!claimAutomaticRecognition(automaticRecognitionAttempts.current, selectedSample.sampleId)) {
      return;
    }
    setBusy("recognize");
    setError(null);
    void recognizeSample(selectedSample)
      .catch((reason) => setError(getRunErrorKey(reason)))
      .finally(() => setBusy(null));
  }, [busy, recognizeSample, selectedSample, workbench?.recognition]);

  const requestRecognition = useCallback(
    async (sample: EditTextLabSample) => {
      setBusy("recognize");
      setError(null);
      try {
        await recognizeSample(sample);
      } catch (reason) {
        setError(getRunErrorKey(reason));
      } finally {
        setBusy(null);
      }
    },
    [recognizeSample],
  );

  const runSample = useCallback(
    async (sample: EditTextLabSample, current: EditTextLabSampleWorkbench) => {
      const region = current.regions.find((candidate) => candidate.id === current.selectedRegionId);
      if (!current.recognition || !region) {
        setError("form.regionRequired");
        return;
      }
      if (!current.sourceText.trim() || !current.replacementText.trim()) {
        setError("form.textRequired");
        return;
      }
      if (
        !isEditTextLabRunReady({
          recognitionId: current.recognition.recognitionId,
          region,
          sourceText: current.sourceText,
          replacementText: current.replacementText,
        })
      ) {
        setError("form.replacementMustDiffer");
        return;
      }
      setBusy("run");
      setError(null);
      try {
        const run = await runEditTextLab({
          sampleId: sample.sampleId,
          recognitionId: current.recognition.recognitionId,
          selectedRegionId: region.id.startsWith("manual-") ? null : region.id,
          sourceText: current.sourceText.trim(),
          replacementText: current.replacementText.trim(),
          polygon: region.polygon,
        });
        appendAndSave(createRunAttempt(run));
      } catch (reason) {
        setError(getRunErrorKey(reason));
      } finally {
        setBusy(null);
      }
    },
    [appendAndSave],
  );

  const runAllDefaults = useCallback(async () => {
    if (!samples.length || busy) return;
    setBusy("all");
    setError(null);
    try {
      const failures = await runEditTextLabBatch(samples, async (sample, index) => {
        setSelectedSampleId(sample.sampleId);
        claimAutomaticRecognition(automaticRecognitionAttempts.current, sample.sampleId);
        setBatchProgress({ current: index + 1, total: samples.length, phase: "recognize" });
        const recognition = await recognizeSample(sample);
        const match = findGroundTruthMatch(sample.expectedRegion, recognition.regions);
        if (!match) {
          appendAndSave(createSkippedAttempt(sample.sampleId));
          return;
        }
        updateWorkbench(sample.sampleId, (current) => ({
          ...current,
          selectedRegionId: match.region.id,
          sourceText: sample.defaultSourceText,
          replacementText: sample.defaultReplacementText,
        }));
        setBatchProgress({ current: index + 1, total: samples.length, phase: "run" });
        const run = await runEditTextLab({
          sampleId: sample.sampleId,
          recognitionId: recognition.recognitionId,
          selectedRegionId: match.region.id,
          sourceText: sample.defaultSourceText,
          replacementText: sample.defaultReplacementText,
          polygon: match.region.polygon,
        });
        appendAndSave(createRunAttempt(run));
      });
      if (failures[0]) setError(getRunErrorKey(failures[0]));
    } finally {
      setBatchProgress(null);
      setBusy(null);
    }
  }, [appendAndSave, busy, recognizeSample, samples, updateWorkbench]);

  const selectedAttempt = useMemo(
    () => (selectedSampleId ? getSummaryAttempt(state, selectedSampleId) : undefined),
    [selectedSampleId, state],
  );
  const artifacts = selectedAttempt?.run?.artifacts ?? {};
  const selectedRegion =
    workbench?.regions.find((region) => region.id === workbench.selectedRegionId) ?? null;
  const canRunSelected = Boolean(
    workbench &&
      isEditTextLabRunReady({
        recognitionId: workbench.recognition?.recognitionId ?? null,
        region: selectedRegion,
        sourceText: workbench.sourceText,
        replacementText: workbench.replacementText,
      }),
  );

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex max-w-[1500px] flex-col gap-4 px-4 py-5 lg:px-6">
        <header className="flex flex-col gap-3 border-border border-b pb-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-muted-foreground text-xs">{t("page.devOnly")}</p>
            <h1 className="font-semibold text-2xl">{t("page.title")}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => void prepare()}
              disabled={!!busy}
              className="rounded-md"
            >
              {busy === "prepare" ? <BerryonLoader size="inline" /> : <SpinnerGap />}
              {t("controls.prepare")}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => selectedSample && void requestRecognition(selectedSample)}
              disabled={!selectedSample || !!busy}
              className="rounded-md"
            >
              <CheckCircle />
              {t("controls.recognize")}
            </Button>
            <Button
              type="button"
              onClick={() =>
                selectedSample && workbench && void runSample(selectedSample, workbench)
              }
              disabled={!selectedSample || !canRunSelected || !!busy}
              className="rounded-md"
            >
              <Play weight="fill" />
              {t("controls.runSample")}
            </Button>
            <Button
              type="button"
              onClick={() => void runAllDefaults()}
              disabled={!samples.length || !!busy}
              className="rounded-md"
            >
              <Stack weight="fill" />
              {t("controls.runAllDefaults")}
            </Button>
          </div>
        </header>

        {error ? (
          <div className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
            <WarningCircle className="mt-0.5 shrink-0" />
            {t(error)}
          </div>
        ) : null}

        {batchProgress ? (
          <div className="flex gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm">
            <BerryonLoader size="inline" />
            {t("status.batchProgress", {
              current: batchProgress.current,
              total: batchProgress.total,
              phase: t(
                batchProgress.phase === "recognize" ? "status.recognizing" : "status.running",
              ),
            })}
          </div>
        ) : null}

        <Tabs
          value={selectedSampleId ?? ""}
          onValueChange={(value) => setSelectedSampleId(value as EditTextLabSampleId)}
        >
          <TabsList
            className="grid h-auto w-full gap-2 bg-transparent p-0 sm:grid-cols-2 xl:grid-cols-4"
            aria-label={t("accessibility.sampleTabs")}
          >
            {samples.map((sample) => (
              <TabsTrigger
                key={sample.sampleId}
                value={sample.sampleId}
                className="h-auto items-stretch justify-start gap-3 whitespace-normal rounded-md border border-border bg-card p-2 text-left data-[state=active]:border-primary data-[state=active]:bg-primary/10"
              >
                <span className="h-14 w-14 shrink-0 overflow-hidden rounded-sm bg-muted">
                  <CdnImage src={sample.sourceUrl} alt="" className="h-full w-full object-cover" />
                </span>
                <span className="min-w-0 self-center">
                  <span className="block font-medium text-sm">{t(sample.titleKey)}</span>
                  <span className="mt-1 line-clamp-2 block text-muted-foreground text-xs">
                    {t(sample.scenarioKey)}
                  </span>
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {selectedSample && workbench ? (
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(340px,0.8fr)]">
            <section className="min-w-0 rounded-md border border-border bg-card p-4">
              <EditTextLabInspector
                sourceUrl={selectedSample.sourceUrl}
                dimensions={selectedSample.dimensions}
                regions={workbench.regions}
                selectedRegionId={workbench.selectedRegionId}
                artifacts={artifacts}
                drawing={workbench.drawing}
                onCancelDrawing={() =>
                  updateWorkbench(selectedSample.sampleId, (current) => ({
                    ...current,
                    drawing: false,
                  }))
                }
                onSelectRegion={(selectedRegionId) =>
                  updateWorkbench(selectedSample.sampleId, (current) => ({
                    ...current,
                    selectedRegionId,
                    sourceText:
                      current.regions.find((region) => region.id === selectedRegionId)?.text ??
                      current.sourceText,
                    drawing: false,
                  }))
                }
                onDrawRegion={(polygon) =>
                  updateWorkbench(selectedSample.sampleId, (current) => {
                    const region = createManualEditTextRegion(polygon, current.regions.length);
                    return {
                      ...current,
                      regions: [...current.regions, region],
                      selectedRegionId: region.id,
                      sourceText: "",
                      replacementText: "",
                      drawing: false,
                    };
                  })
                }
              />
            </section>
            <aside className="min-w-0 space-y-4">
              <EditTextLabRegions
                regions={workbench.regions}
                selectedRegionId={workbench.selectedRegionId}
                sourceText={workbench.sourceText}
                replacementText={workbench.replacementText}
                drawing={workbench.drawing}
                recognition={workbench.recognition}
                recognizing={busy === "recognize" || batchProgress?.phase === "recognize"}
                disabled={!!busy}
                onSelectRegion={(region) =>
                  updateWorkbench(selectedSample.sampleId, (current) => ({
                    ...current,
                    selectedRegionId: region.id,
                    sourceText: region.text,
                    drawing: false,
                  }))
                }
                onRemoveRegion={(regionId) =>
                  updateWorkbench(selectedSample.sampleId, (current) => ({
                    ...current,
                    regions: current.regions.filter((region) => region.id !== regionId),
                    selectedRegionId:
                      current.selectedRegionId === regionId ? null : current.selectedRegionId,
                  }))
                }
                onSourceTextChange={(sourceText) =>
                  updateWorkbench(selectedSample.sampleId, (current) => ({
                    ...current,
                    sourceText,
                    regions: current.regions.map((region) =>
                      region.id === current.selectedRegionId
                        ? { ...region, text: sourceText }
                        : region,
                    ),
                  }))
                }
                onReplacementTextChange={(replacementText) =>
                  updateWorkbench(selectedSample.sampleId, (current) => ({
                    ...current,
                    replacementText,
                  }))
                }
                onStartDrawing={() =>
                  updateWorkbench(selectedSample.sampleId, (current) => ({
                    ...current,
                    drawing: !current.drawing,
                  }))
                }
              />
              <EditTextLabReportPanel
                samples={samples}
                selectedSampleId={selectedSample.sampleId}
                state={state}
                onStateChange={saveState}
                onSelectSample={setSelectedSampleId}
                onClear={() => {
                  const storage = getEditTextLabBrowserStorage();
                  if (storage) clearEditTextLabSession(storage);
                  saveState(createEmptyEditTextLabState());
                }}
              />
            </aside>
          </div>
        ) : (
          <div className="rounded-md border border-border bg-card p-6 text-muted-foreground text-sm">
            {t("status.preparing")}
          </div>
        )}
      </div>
    </main>
  );
}
