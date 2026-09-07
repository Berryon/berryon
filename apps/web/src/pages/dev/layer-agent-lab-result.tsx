import { CdnImage } from "@/components/common/cdn-image";
import { cn } from "@/lib/utils";
import { CheckCircle, Clock, ImageSquare, ListBullets, WarningCircle } from "@phosphor-icons/react";
import type { LayerAgentResult } from "./layer-agent-lab-types";

function formatDuration(ms: number) {
  return ms < 1_000 ? `${ms} ms` : `${(ms / 1_000).toFixed(1)} s`;
}

function ImageResult({
  image,
  index,
}: {
  image: LayerAgentResult["images"][number];
  index: number;
}) {
  return (
    <article className="overflow-hidden rounded-md border border-border bg-background">
      <div className="flex min-h-64 items-center justify-center bg-muted/20 p-3">
        <CdnImage
          src={image.imageUrl}
          alt={`GPT-5.6 generation call ${index + 1}`}
          className="max-h-[520px] max-w-full object-contain"
        />
      </div>
      <div className="space-y-2 border-border border-t p-3">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-medium">Image call {index + 1}</span>
          <span className="text-muted-foreground text-xs">
            {(image.fileSize / 1024).toFixed(0)} KB
          </span>
        </div>
        {image.revisedPrompt ? (
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
              Revised image prompt
            </summary>
            <p className="mt-2 whitespace-pre-wrap rounded-md border border-border bg-muted/20 p-3 leading-relaxed text-foreground">
              {image.revisedPrompt}
            </p>
          </details>
        ) : null}
      </div>
    </article>
  );
}

export function LayerAgentLabResult({ result }: { result: LayerAgentResult }) {
  const producedMultipleImages = result.images.length > 1;

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3 border-border border-b pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-lg">Actual Responses API output</h2>
            <span
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium",
                producedMultipleImages
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-border bg-muted/25 text-muted-foreground",
              )}
            >
              {producedMultipleImages ? <CheckCircle weight="fill" /> : <ImageSquare />}
              {result.images.length} image call{result.images.length === 1 ? "" : "s"}
            </span>
          </div>
          <p className="mt-1 text-muted-foreground text-sm">
            {result.model} · {result.strategy} · {result.status ?? "unknown status"}
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm">
          <Clock className="text-muted-foreground" />
          {formatDuration(result.durationMs)}
        </span>
      </header>

      {result.images.length === 0 ? (
        <div className="flex gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-100 text-sm">
          <WarningCircle className="mt-0.5 shrink-0" />
          The model completed without returning an image_generation_call result.
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {result.images.map((image, index) => (
            <ImageResult key={image.id} image={image} index={index} />
          ))}
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-md border border-border bg-background p-3">
          <div className="flex items-center gap-2 text-sm">
            <ListBullets className="text-muted-foreground" />
            <span className="font-medium">Output item sequence</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {result.outputItems.map((item, index) => (
              <span
                key={`${item.type}-${index}`}
                className="rounded-sm border border-border bg-muted/20 px-2 py-1 font-mono text-xs"
              >
                {index + 1}. {item.type}
              </span>
            ))}
          </div>
        </div>

        <details className="rounded-md border border-border bg-background p-3">
          <summary className="cursor-pointer font-medium text-sm">
            Usage and response metadata
          </summary>
          <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-muted/20 p-3 text-xs">
            {JSON.stringify(
              {
                responseId: result.responseId,
                messages: result.messages,
                usage: result.usage,
              },
              null,
              2,
            )}
          </pre>
        </details>
      </div>
    </section>
  );
}
