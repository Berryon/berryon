import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { api, unwrap } from "@/lib/api";
import { cn } from "@/lib/utils";
import { CheckCircle, ImageSquare, Play, Stack, WarningCircle } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { EvalSummary, ResultPanel, formatMs } from "./decompose-lab-results";
import {
  LAYER_OPTIONS,
  type LabNumLayers,
  type LabResponse,
  type LabResultEntry,
  type LabSample,
  PROCESSING_MODES,
  type ProcessingMode,
} from "./decompose-lab-types";

function getInitialSampleId() {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("sample") ?? "";
}

function SampleCard({
  sample,
  selected,
  onSelect,
}: {
  sample: LabSample;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "overflow-hidden rounded-md border bg-card text-left transition-colors",
        selected
          ? "border-primary/55 ring-2 ring-primary/25"
          : "border-border hover:border-foreground/30",
      )}
    >
      <div className="aspect-[10/7] bg-muted/25">
        <CdnImage src={sample.imageUrl} alt="" className="h-full w-full object-cover" />
      </div>
      <div className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-semibold text-sm">{sample.title}</h2>
          {selected ? <CheckCircle weight="fill" className="mt-0.5 shrink-0 text-primary" /> : null}
        </div>
        <p className="text-muted-foreground text-xs">{sample.description}</p>
        <span className="inline-flex text-[11px] text-primary">
          {sample.sourceLabel} · {sample.licenseLabel}
        </span>
        <div className="flex flex-wrap gap-1">
          {sample.expectedElements.slice(0, 4).map((item) => (
            <span
              key={item}
              className="rounded-sm border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground"
            >
              {item}
            </span>
          ))}
        </div>
      </div>
    </button>
  );
}

function LayerOption({
  value,
  selected,
  onSelect,
}: {
  value: LabNumLayers;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "h-10 rounded-md border px-3 text-sm transition-colors",
        selected
          ? "border-primary/40 bg-primary/10 text-foreground"
          : "border-border bg-background text-muted-foreground hover:bg-muted/30 hover:text-foreground",
      )}
    >
      {value}
    </button>
  );
}

function SourcePanel({ entry }: { entry: LabResultEntry }) {
  return (
    <div>
      <p className="mb-2 text-muted-foreground text-sm">Source image</p>
      <div className="overflow-hidden rounded-md border border-border bg-muted/25">
        <CdnImage src={entry.imageUrl} alt="" className="max-h-[420px] w-full object-contain" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-md border border-border bg-background px-3 py-2">
          <div className="text-muted-foreground text-xs">Wall time</div>
          <div className="mt-1 font-medium">{formatMs(entry.response.totalDurationMs)}</div>
        </div>
        <div className="rounded-md border border-border bg-background px-3 py-2">
          <div className="text-muted-foreground text-xs">Started</div>
          <div className="mt-1 font-medium">
            {new Date(entry.response.startedAt).toLocaleTimeString()}
          </div>
        </div>
      </div>
    </div>
  );
}

export function DecomposeLabPage() {
  const [samples, setSamples] = useState<LabSample[]>([]);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [isLoadingSamples, setIsLoadingSamples] = useState(false);
  const [selectedSampleId, setSelectedSampleId] = useState(getInitialSampleId);
  const [selectedNumLayers, setSelectedNumLayers] = useState<LabNumLayers>(4);
  const [processingMode, setProcessingMode] = useState<ProcessingMode>("fast");
  const [compareLayerD, setCompareLayerD] = useState(false);
  const [runsBySample, setRunsBySample] = useState<Record<string, LabResponse>>({});
  const [customImageUrl, setCustomImageUrl] = useState("");
  const [customRun, setCustomRun] = useState<LabResponse | null>(null);
  const [runningLabel, setRunningLabel] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingSamples(true);
    unwrap(api.api.dev["decompose-lab"].samples.$get())
      .then((data) => {
        if (cancelled) return;
        const nextSamples = (data as { samples: LabSample[] }).samples;
        setSamples(nextSamples);
        setSampleError(null);
        setSelectedSampleId((current) => current || nextSamples[0]?.id || "");
      })
      .catch((error) => {
        if (!cancelled) setSampleError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSamples(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedSample = samples.find((sample) => sample.id === selectedSampleId) ?? samples[0];
  const resultEntries = useMemo<LabResultEntry[]>(() => {
    const samplesById = new Map(samples.map((sample) => [sample.id, sample]));
    const sampleEntries = Object.entries(runsBySample).flatMap(([key, response]) => {
      const sampleId = key.split(":")[0];
      const sample = samplesById.get(sampleId);
      if (!sample) return [];
      return [
        {
          id: key,
          title: `${sample.title} · ${response.numLayers} requested`,
          imageUrl: sample.imageUrl,
          response,
        },
      ];
    });
    return customRun
      ? [
          ...sampleEntries,
          {
            id: "custom",
            title: `Custom URL · ${customRun.numLayers} requested`,
            imageUrl: customRun.imageUrl,
            response: customRun,
          },
        ]
      : sampleEntries;
  }, [customRun, runsBySample, samples]);

  const runImage = async (imageUrl: string) => {
    const strategies = compareLayerD
      ? (["seedream-layerize", "qwen-layered", "layerd"] as const)
      : (["seedream-layerize", "qwen-layered"] as const);
    return (await unwrap(
      api.api.dev["decompose-lab"].run.$post({
        json: {
          imageUrl,
          strategies: [...strategies],
          numLayers: selectedNumLayers,
          processingMode,
        },
      }),
    )) as LabResponse;
  };

  const runSelectedSample = async () => {
    if (!selectedSample || runningLabel) return;
    setRunningLabel(selectedSample.title);
    try {
      const response = await runImage(selectedSample.imageUrl);
      setRunsBySample((current) => ({
        ...current,
        [`${selectedSample.id}:${selectedNumLayers}`]: response,
      }));
    } finally {
      setRunningLabel(null);
    }
  };

  const runAllSamples = async () => {
    if (samples.length === 0 || runningLabel) return;
    try {
      for (const sample of samples) {
        setSelectedSampleId(sample.id);
        setRunningLabel(sample.title);
        const response = await runImage(sample.imageUrl);
        setRunsBySample((current) => ({
          ...current,
          [`${sample.id}:${selectedNumLayers}`]: response,
        }));
      }
    } finally {
      setRunningLabel(null);
    }
  };

  const runCustomImage = async () => {
    if (!customImageUrl.trim() || runningLabel) return;
    setRunningLabel("Custom URL");
    try {
      setCustomRun(await runImage(customImageUrl.trim()));
    } finally {
      setRunningLabel(null);
    }
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-6">
        <header className="flex flex-col gap-4 border-border border-b pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mb-2 text-muted-foreground text-xs uppercase">Decompose Lab</p>
            <h1 className="font-semibold text-2xl">Layer decomposition experiments</h1>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground text-sm">
            <ImageSquare />
            <span>{resultEntries.length} completed sample runs</span>
          </div>
        </header>

        <section className="rounded-md border border-border bg-card p-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="font-semibold text-lg">Qwen layered sample set</h2>
              <p className="mt-1 text-muted-foreground text-sm">
                Four real user-scenario images are cached by the dev API to R2. Qwen requires an
                integer layer count from 2 to 8.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={runSelectedSample}
                disabled={!selectedSample || !!runningLabel}
                className="h-10 rounded-md"
              >
                <Play weight="fill" />
                Run selected
              </Button>
              <Button
                onClick={runAllSamples}
                disabled={samples.length === 0 || !!runningLabel}
                className="h-10 rounded-md"
              >
                <Stack weight="fill" />
                Run all samples
              </Button>
            </div>
          </div>

          {sampleError ? (
            <div className="mt-4 flex gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-100 text-sm">
              <WarningCircle className="mt-0.5 shrink-0" />
              <span>{sampleError}</span>
            </div>
          ) : null}

          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {samples.map((sample) => (
              <SampleCard
                key={sample.id}
                sample={sample}
                selected={sample.id === selectedSample?.id}
                onSelect={() => setSelectedSampleId(sample.id)}
              />
            ))}
            {isLoadingSamples ? (
              <div className="flex min-h-72 items-center justify-center rounded-md border border-border bg-muted/25 text-muted-foreground text-sm">
                Loading samples
              </div>
            ) : null}
          </div>
        </section>

        <section className="grid gap-4 rounded-md border border-border bg-card p-4 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="space-y-3">
            <div>
              <div className="mb-2 text-muted-foreground text-sm">Requested layers</div>
              <div className="flex flex-wrap gap-2">
                {LAYER_OPTIONS.map((value) => (
                  <LayerOption
                    key={value}
                    value={value}
                    selected={selectedNumLayers === value}
                    onSelect={() => setSelectedNumLayers(value)}
                  />
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 text-muted-foreground text-sm">Processing budget</div>
              <div className="grid gap-2 sm:grid-cols-3">
                {PROCESSING_MODES.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setProcessingMode(mode.id)}
                    className={cn(
                      "rounded-md border p-3 text-left transition-colors",
                      processingMode === mode.id
                        ? "border-primary/40 bg-primary/10"
                        : "border-border bg-background hover:bg-muted/30",
                    )}
                  >
                    <span className="block font-medium text-sm">{mode.label}</span>
                    <span className="mt-1 block text-muted-foreground text-xs">{mode.detail}</span>
                  </button>
                ))}
              </div>
            </div>
            <label
              className="flex items-center gap-2 text-sm"
              htmlFor="decompose-lab-layerd-comparison"
            >
              <Switch
                id="decompose-lab-layerd-comparison"
                checked={compareLayerD}
                onCheckedChange={setCompareLayerD}
                aria-label="Run optional LayerD comparison in parallel"
              />
              <span>Run optional LayerD comparison in parallel</span>
            </label>
            <label className="block" htmlFor="decompose-lab-custom-url">
              <span className="mb-1.5 block text-muted-foreground text-sm">Custom image URL</span>
              <Input
                id="decompose-lab-custom-url"
                value={customImageUrl}
                onChange={(event) => setCustomImageUrl(event.target.value)}
                placeholder="https://img.berryon.art/..."
                className="h-10 rounded-md"
              />
            </label>
          </div>
          <div className="flex items-end">
            <Button
              variant="outline"
              onClick={runCustomImage}
              disabled={!customImageUrl.trim() || !!runningLabel}
              className="h-10 rounded-md px-4"
            >
              <Play weight="fill" />
              Run custom
            </Button>
          </div>
        </section>

        {runningLabel ? (
          <div className="rounded-md border border-primary/30 bg-primary/10 px-4 py-3 text-sm">
            Running {runningLabel}
          </div>
        ) : null}

        <EvalSummary entries={resultEntries} />

        {resultEntries.map((entry) => (
          <section
            key={entry.id}
            className="grid gap-4 rounded-md border border-border bg-card p-4 lg:grid-cols-[360px_minmax(0,1fr)]"
          >
            <SourcePanel entry={entry} />
            <div className="space-y-4">
              {entry.response.results.map((item) => (
                <ResultPanel key={item.strategy} result={item} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}

export default DecomposeLabPage;
