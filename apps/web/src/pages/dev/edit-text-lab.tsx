import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CheckCircle, Play, SpinnerGap, Stack, WarningCircle } from "@phosphor-icons/react";
import type {
  EditTextLabPrepareResponse,
  EditTextLabRecognizeResponse,
  EditTextLabSample,
  NormalizedPoint,
  OcrRegion,
} from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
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

type SampleWorkbench = {
  recognition: EditTextLabRecognizeResponse | null;
  regions: OcrRegion[];
  selectedRegionId: string | null;
  sourceText: string;
  replacementText: string;
  drawing: boolean;
};

function manualRegion(polygon: NormalizedPoint[], index: number): OcrRegion {
  const xs = polygon.map((point) => point.x);
  const ys = polygon.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    id: `manual-${Date.now()}-${index}`,
    providerIndex: 1_000_000 + index,
    text: "",
    confidence: null,
    polygon,
    bbox: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y },
  };
}

function makeWorkbench(sample: EditTextLabSample, current?: SampleWorkbench): SampleWorkbench {
  return (
    current ?? {
      recognition: null,
      regions: [],
      selectedRegionId: null,
      sourceText: sample.defaultSourceText,
      replacementText: sample.defaultReplacementText,
      drawing: false,
    }
  );
}

function getRunError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function EditTextLabPage() {
  const { t } = useTranslation("editTextLab");
  const [prepared, setPrepared] = useState<EditTextLabPrepareResponse | null>(null);
  const [selectedSampleId, setSelectedSampleId] = useState<EditTextLabSampleId | null>(null);
  const [workbenches, setWorkbenches] = useState<
    Partial<Record<EditTextLabSampleId, SampleWorkbench>>
  >({});
  const [state, setState] = useState<EditTextLabState>(() => {
    const storage = getEditTextLabBrowserStorage();
    return storage ? loadEditTextLabState(storage) : createEmptyEditTextLabState();
  });
  const stateRef = useRef(state);
  const [busy, setBusy] = useState<"prepare" | "recognize" | "run" | "all" | null>(null);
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
      setPrepared(next);
      setSelectedSampleId((current) => current ?? next.samples[0]?.sampleId ?? null);
      setWorkbenches((current) =>
        Object.fromEntries(
          next.samples.map((sample) => [
            sample.sampleId,
            makeWorkbench(sample, current[sample.sampleId]),
          ]),
        ),
      );
    } catch (reason) {
      setError(getRunError(reason));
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
    ? makeWorkbench(selectedSample, workbenches[selectedSample.sampleId])
    : null;

  const updateWorkbench = useCallback(
    (sampleId: EditTextLabSampleId, update: (current: SampleWorkbench) => SampleWorkbench) => {
      setWorkbenches((current) => {
        const sample = samples.find((candidate) => candidate.sampleId === sampleId);
        if (!sample) return current;
        return { ...current, [sampleId]: update(makeWorkbench(sample, current[sampleId])) };
      });
    },
    [samples],
  );

  const recognizeSample = useCallback(
    async (sample: EditTextLabSample) => {
      const recognition = await recognizeEditTextLab({ sampleId: sample.sampleId });
      updateWorkbench(sample.sampleId, (current) => ({
        ...current,
        recognition,
        regions: recognition.regions,
        selectedRegionId: recognition.regions[0]?.id ?? null,
        sourceText: recognition.regions[0]?.text ?? current.sourceText,
        drawing: false,
      }));
      return recognition;
    },
    [updateWorkbench],
  );

  useEffect(() => {
    if (!selectedSample || workbench?.recognition || busy) return;
    setBusy("recognize");
    setError(null);
    void recognizeSample(selectedSample)
      .catch((reason) => setError(getRunError(reason)))
      .finally(() => setBusy(null));
  }, [busy, recognizeSample, selectedSample, workbench?.recognition]);

  const requestRecognition = useCallback(
    async (sample: EditTextLabSample) => {
      setBusy("recognize");
      setError(null);
      try {
        await recognizeSample(sample);
      } catch (reason) {
        setError(getRunError(reason));
      } finally {
        setBusy(null);
      }
    },
    [recognizeSample],
  );

  const runSample = useCallback(
    async (sample: EditTextLabSample, current: SampleWorkbench) => {
      const region = current.regions.find((candidate) => candidate.id === current.selectedRegionId);
      if (!current.recognition || !region) {
        setError(t("form.regionRequired"));
        return;
      }
      if (current.sourceText.trim() === current.replacementText.trim()) {
        setError(t("form.replacementMustDiffer"));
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
        setError(getRunError(reason));
      } finally {
        setBusy(null);
      }
    },
    [appendAndSave, t],
  );

  const runAllDefaults = useCallback(async () => {
    if (!samples.length || busy) return;
    setBusy("all");
    setError(null);
    try {
      for (const sample of samples) {
        setSelectedSampleId(sample.sampleId);
        const recognition = await recognizeSample(sample);
        const match = findGroundTruthMatch(sample.expectedRegion, recognition.regions);
        if (!match) {
          appendAndSave(createSkippedAttempt(sample.sampleId));
          continue;
        }
        const run = await runEditTextLab({
          sampleId: sample.sampleId,
          recognitionId: recognition.recognitionId,
          selectedRegionId: match.region.id,
          sourceText: sample.defaultSourceText,
          replacementText: sample.defaultReplacementText,
          polygon: match.region.polygon,
        });
        appendAndSave(createRunAttempt(run));
      }
    } catch (reason) {
      setError(getRunError(reason));
    } finally {
      setBusy(null);
    }
  }, [appendAndSave, busy, recognizeSample, samples]);

  const selectedAttempt = useMemo(
    () => (selectedSampleId ? getSummaryAttempt(state, selectedSampleId) : undefined),
    [selectedSampleId, state],
  );
  const artifacts = selectedAttempt?.run?.artifacts ?? {};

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
              <SpinnerGap className={busy === "prepare" ? "animate-spin" : ""} />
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
              disabled={!selectedSample || !workbench || !!busy}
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
            {error}
          </div>
        ) : null}

        <div
          className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4"
          role="tablist"
          aria-label={t("accessibility.sampleTabs")}
        >
          {samples.map((sample) => (
            <button
              key={sample.sampleId}
              type="button"
              role="tab"
              aria-selected={sample.sampleId === selectedSampleId}
              onClick={() => setSelectedSampleId(sample.sampleId)}
              className={cn(
                "rounded-md border p-3 text-left",
                sample.sampleId === selectedSampleId
                  ? "border-primary bg-primary/10"
                  : "border-border bg-card hover:bg-accent",
              )}
            >
              <div className="font-medium text-sm">{t(sample.titleKey)}</div>
              <div className="mt-1 text-muted-foreground text-xs">{t(sample.scenarioKey)}</div>
            </button>
          ))}
        </div>

        {selectedSample && workbench ? (
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(340px,0.8fr)]">
            <section className="rounded-md border border-border bg-card p-4">
              <EditTextLabInspector
                sourceUrl={selectedSample.sourceUrl}
                dimensions={selectedSample.dimensions}
                regions={workbench.regions}
                selectedRegionId={workbench.selectedRegionId}
                artifacts={artifacts}
                drawing={workbench.drawing}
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
                    const region = manualRegion(polygon, current.regions.length);
                    return {
                      ...current,
                      regions: [...current.regions, region],
                      selectedRegionId: region.id,
                      sourceText: "",
                      drawing: false,
                    };
                  })
                }
              />
            </section>
            <aside className="space-y-4">
              <EditTextLabRegions
                regions={workbench.regions}
                selectedRegionId={workbench.selectedRegionId}
                sourceText={workbench.sourceText}
                replacementText={workbench.replacementText}
                drawing={workbench.drawing}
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
