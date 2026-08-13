import { CdnImage } from "@/components/common/cdn-image";
import { cn } from "@/lib/utils";
import { CheckCircle, Clock, Stack, WarningCircle, XCircle } from "@phosphor-icons/react";
import type {
  LabArtifact,
  LabLayer,
  LabResultEntry,
  LabRunResult,
  RunStatus,
} from "./decompose-lab-types";

export function formatMs(durationMs: number) {
  if (durationMs < 1000) return `${durationMs} ms`;
  return `${(durationMs / 1000).toFixed(1)} s`;
}

function StatusPill({ status }: { status: RunStatus }) {
  const Icon = status === "succeeded" ? CheckCircle : XCircle;
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium",
        status === "succeeded"
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          : "border-red-500/35 bg-red-500/10 text-red-300",
      )}
    >
      <Icon weight="fill" />
      {status}
    </span>
  );
}

function CompositePreview({ result }: { result: LabRunResult }) {
  const background = result.layers.find((layer) => layer.type === "background");
  const subjects = result.layers
    .filter((layer) => layer.type === "subject")
    .sort((a, b) => a.index - b.index);

  if (!background) {
    return (
      <div className="flex min-h-80 items-center justify-center rounded-md border border-border bg-muted/25 text-muted-foreground text-sm">
        No composited preview
      </div>
    );
  }

  return (
    <div
      className="relative w-full overflow-hidden rounded-md border border-border bg-[linear-gradient(45deg,hsl(var(--muted))_25%,transparent_25%),linear-gradient(-45deg,hsl(var(--muted))_25%,transparent_25%),linear-gradient(45deg,transparent_75%,hsl(var(--muted))_75%),linear-gradient(-45deg,transparent_75%,hsl(var(--muted))_75%)] [background-position:0_0,0_8px,8px_-8px,-8px_0] [background-size:16px_16px]"
      style={{ aspectRatio: `${background.width} / ${background.height}` }}
    >
      <CdnImage
        src={background.imageDataUrl}
        alt=""
        className="absolute inset-0 h-full w-full object-fill"
      />
      {subjects.map((layer) => (
        <CdnImage
          key={layer.id}
          src={layer.imageDataUrl}
          alt=""
          className="absolute object-fill"
          style={{
            left: `${layer.bbox.x * 100}%`,
            top: `${layer.bbox.y * 100}%`,
            width: `${layer.bbox.w * 100}%`,
            height: `${layer.bbox.h * 100}%`,
          }}
        />
      ))}
    </div>
  );
}

function LayerStrip({ layers }: { layers: LabLayer[] }) {
  if (layers.length === 0) return null;

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {layers
        .slice()
        .sort((a, b) => a.index - b.index)
        .map((layer) => (
          <div
            key={layer.id}
            className="overflow-hidden rounded-md border border-border bg-background"
          >
            <div className="flex h-28 items-center justify-center bg-muted/25 p-2">
              <CdnImage
                src={layer.imageDataUrl}
                alt=""
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="border-border border-t px-3 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-foreground">
                  {layer.type} #{layer.index}
                </span>
                <span className="text-muted-foreground">{layer.areaPercent.toFixed(1)}%</span>
              </div>
              <div className="mt-1 text-muted-foreground">
                {layer.width} x {layer.height}
              </div>
              {layer.quality ? (
                <div className="mt-1 text-muted-foreground">
                  alpha {(layer.quality.alphaCoverage * 100).toFixed(0)}%
                </div>
              ) : null}
            </div>
          </div>
        ))}
    </div>
  );
}

function ArtifactStrip({ artifacts }: { artifacts: LabArtifact[] }) {
  if (artifacts.length === 0) return null;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {artifacts.map((artifact) => (
        <figure
          key={artifact.id}
          className="overflow-hidden rounded-md border border-border bg-background"
        >
          <div className="flex h-40 items-center justify-center bg-muted/25 p-2">
            <CdnImage
              src={artifact.imageDataUrl}
              alt=""
              className="max-h-full max-w-full object-contain"
            />
          </div>
          <figcaption className="border-border border-t px-3 py-2 text-muted-foreground text-xs">
            {artifact.label} · {artifact.width} x {artifact.height}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function ResultPanel({ result }: { result: LabRunResult }) {
  return (
    <section className="rounded-md border border-border bg-card p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-lg">{result.label}</h2>
            <StatusPill status={result.status} />
          </div>
          <p className="mt-1 max-w-3xl text-muted-foreground text-sm">{result.summary}</p>
        </div>
        <div className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm">
          <Clock className="text-muted-foreground" />
          <span>{formatMs(result.durationMs)}</span>
        </div>
      </header>

      {result.providerRequestId ? (
        <p className="mt-3 text-muted-foreground text-xs">
          Provider request: {result.providerRequestId}
        </p>
      ) : null}

      {result.timings ? (
        <div className="mt-3 flex flex-wrap gap-2 text-muted-foreground text-xs">
          {Object.entries(result.timings).map(([label, duration]) => (
            <span key={label} className="rounded-md border border-border bg-background px-2 py-1">
              {label}: {formatMs(duration)}
            </span>
          ))}
        </div>
      ) : null}

      {result.error ? (
        <div className="mt-4 flex gap-2 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-200 text-sm">
          <WarningCircle className="mt-0.5 shrink-0" />
          <span>{result.error}</span>
        </div>
      ) : null}

      {result.warnings?.length ? (
        <div className="mt-4 space-y-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-100 text-sm">
          {result.warnings.map((warning) => (
            <div key={warning} className="flex gap-2">
              <WarningCircle className="mt-0.5 shrink-0" />
              <span>{warning}</span>
            </div>
          ))}
        </div>
      ) : null}

      {result.layers.length > 0 ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
          <CompositePreview result={result} />
          <div className="space-y-4">
            <div>
              <div className="mb-2 flex items-center gap-2 text-muted-foreground text-sm">
                <Stack />
                <span>{result.layers.length} layers</span>
              </div>
              <LayerStrip layers={result.layers} />
            </div>
            <ArtifactStrip artifacts={result.artifacts} />
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function EvalSummary({ entries }: { entries: LabResultEntry[] }) {
  if (entries.length === 0) return null;

  return (
    <section className="rounded-md border border-border bg-card p-4">
      <h2 className="font-semibold text-lg">Eval summary</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead className="text-muted-foreground">
            <tr className="border-border border-b">
              <th className="py-2 pr-3 text-left font-medium">Sample</th>
              <th className="px-3 py-2 text-left font-medium">Requested</th>
              <th className="px-3 py-2 text-left font-medium">Qwen</th>
              <th className="px-3 py-2 text-left font-medium">LayerD</th>
              <th className="py-2 pl-3 text-left font-medium">Result</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const qwen = entry.response.results.find((item) => item.strategy === "qwen-layered");
              const layerd = entry.response.results.find((item) => item.strategy === "layerd");
              return (
                <tr key={entry.id} className="border-border border-b last:border-0">
                  <td className="py-3 pr-3 font-medium">{entry.title}</td>
                  <td className="px-3 py-3 text-muted-foreground">
                    {entry.response.numLayers} layers
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">
                    {qwen
                      ? `${qwen.status}, ${formatMs(qwen.durationMs)}, ${qwen.layers.length} layers`
                      : "-"}
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">
                    {layerd
                      ? `${layerd.status}, ${formatMs(layerd.durationMs)}, ${layerd.layers.length} layers`
                      : "-"}
                  </td>
                  <td className="py-3 pl-3 text-muted-foreground">
                    {entry.response.processingMode}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
