import { Flask, ImageSquare, Play, StackSimple } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, unwrap } from "@/lib/api";
import { cn } from "@/lib/utils";
import { LayerAgentLabResult } from "./layer-agent-lab-result";
import type {
  LayerAgentConfig,
  LayerAgentModel,
  LayerAgentQuality,
  LayerAgentResult,
  LayerAgentStrategy,
} from "./layer-agent-lab-types";

const FALLBACK_IMAGE =
  "https://img.berryon.ai/dev/decompose-lab/v2-real/skincare-product-packaging.jpg";

const STRATEGY_COPY: Record<
  LayerAgentStrategy,
  { label: string; description: string; icon: typeof StackSimple }
> = {
  "separate-calls": {
    label: "Separate calls",
    description: "Ask GPT-5.6 to return one image_generation_call per final layer.",
    icon: StackSimple,
  },
  "sprite-sheet": {
    label: "Sprite sheet",
    description: "Ask for one green-screen asset board, matching the public demo workflow.",
    icon: ImageSquare,
  },
};

function StrategyButton({
  strategy,
  selected,
  onClick,
}: {
  strategy: LayerAgentStrategy;
  selected: boolean;
  onClick: () => void;
}) {
  const copy = STRATEGY_COPY[strategy];
  const Icon = copy.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex min-h-24 items-start gap-3 rounded-md border p-3 text-left transition-colors",
        selected
          ? "border-primary/45 bg-primary/10"
          : "border-border bg-background hover:bg-muted/25",
      )}
    >
      <Icon className="mt-0.5 shrink-0" />
      <span>
        <span className="block font-medium text-sm">{copy.label}</span>
        <span className="mt-1 block text-muted-foreground text-xs leading-relaxed">
          {copy.description}
        </span>
      </span>
    </button>
  );
}

export function LayerAgentLabPage() {
  const [config, setConfig] = useState<LayerAgentConfig | null>(null);
  const [imageUrl, setImageUrl] = useState(FALLBACK_IMAGE);
  const [model, setModel] = useState<LayerAgentModel>("gpt-5.6-luna");
  const [quality, setQuality] = useState<LayerAgentQuality>("low");
  const [strategy, setStrategy] = useState<LayerAgentStrategy>("separate-calls");
  const [prompt, setPrompt] = useState("");
  const [result, setResult] = useState<LayerAgentResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    unwrap(api.api.dev["layer-agent-lab"].config.$get())
      .then((value) => {
        if (cancelled) return;
        const next = value as LayerAgentConfig;
        setConfig(next);
        setPrompt(next.defaultPrompts["separate-calls"]);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const changeStrategy = (next: LayerAgentStrategy) => {
    setStrategy(next);
    if (config) setPrompt(config.defaultPrompts[next]);
  };

  const run = async () => {
    if (!imageUrl.trim() || !prompt.trim() || isRunning) return;
    setIsRunning(true);
    setError(null);
    try {
      const data = await unwrap(
        api.api.dev["layer-agent-lab"].run.$post({
          json: {
            imageUrl: imageUrl.trim(),
            model,
            strategy,
            prompt: prompt.trim(),
            quality,
          },
        }),
      );
      setResult(data as LayerAgentResult);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-6">
        <header className="flex flex-wrap items-end justify-between gap-4 border-border border-b pb-5">
          <div>
            <p className="mb-2 flex items-center gap-2 text-muted-foreground text-xs uppercase">
              <Flask />
              GPT-5.6 Layer Agent Lab
            </p>
            <h1 className="font-semibold text-2xl">Inspect the real Responses API output</h1>
            <p className="mt-2 max-w-3xl text-muted-foreground text-sm">
              APIMart transport, GPT-5.6 reasoning, and the built-in image generation tool. Every
              returned image call is shown independently.
            </p>
          </div>
          <span
            className={cn(
              "rounded-md border px-3 py-2 text-sm",
              config?.configured
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                : "border-border bg-muted/25 text-muted-foreground",
            )}
          >
            {config?.configured ? "APIMart connected" : "Checking APIMart"}
          </span>
        </header>

        <section className="grid gap-5 lg:grid-cols-[minmax(0,0.82fr)_minmax(420px,1.18fr)]">
          <div className="space-y-4">
            <div className="overflow-hidden rounded-md border border-border bg-muted/20">
              <img
                src={imageUrl}
                alt="Experiment source"
                className="max-h-[520px] w-full object-contain"
              />
            </div>
            <label className="block" htmlFor="layer-agent-image-url">
              <span className="mb-1.5 block text-muted-foreground text-sm">Source image URL</span>
              <Input
                id="layer-agent-image-url"
                value={imageUrl}
                onChange={(event) => setImageUrl(event.target.value)}
                className="h-10 rounded-md"
              />
            </label>
          </div>

          <div className="space-y-4 rounded-md border border-border bg-card p-4">
            <div>
              <p className="mb-2 text-muted-foreground text-sm">Strategy</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {(Object.keys(STRATEGY_COPY) as LayerAgentStrategy[]).map((value) => (
                  <StrategyButton
                    key={value}
                    strategy={value}
                    selected={strategy === value}
                    onClick={() => changeStrategy(value)}
                  />
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-muted-foreground text-sm">Model</span>
                <select
                  value={model}
                  onChange={(event) => setModel(event.target.value as LayerAgentModel)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {(config?.models ?? ["gpt-5.6-luna"]).map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-muted-foreground text-sm">Image quality</span>
                <select
                  value={quality}
                  onChange={(event) => setQuality(event.target.value as LayerAgentQuality)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="low">Low — capability probe</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>
            </div>

            <label className="block" htmlFor="layer-agent-prompt">
              <span className="mb-1.5 block text-muted-foreground text-sm">
                Prompt sent to GPT-5.6
              </span>
              <Textarea
                id="layer-agent-prompt"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                className="min-h-64 resize-y rounded-md font-mono text-xs leading-relaxed"
              />
            </label>

            <Button
              onClick={run}
              disabled={!config?.configured || !imageUrl.trim() || !prompt.trim() || isRunning}
              className="h-10 w-full rounded-md"
            >
              {isRunning ? (
                <>
                  <BerryonLoader size="inline" />
                  Running Responses API
                </>
              ) : (
                <>
                  <Play weight="fill" />
                  Run experiment
                </>
              )}
            </Button>
          </div>
        </section>

        {error ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-destructive text-sm">
            {error}
          </div>
        ) : null}

        {result ? (
          <div className="rounded-md border border-border bg-card p-4">
            <LayerAgentLabResult result={result} />
          </div>
        ) : (
          <div className="flex min-h-36 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground text-sm">
            Run a strategy to inspect image call count, revised prompts, and returned images.
          </div>
        )}
      </div>
    </main>
  );
}

export default LayerAgentLabPage;
