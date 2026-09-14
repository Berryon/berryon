import { useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { spriteSheetExample as example } from "../../data/sprite-sheet-example";
import { FOCUS_RING } from "./image-tools-ui";

export function SpriteSheetExample() {
  const [playing, setPlaying] = useState(false);
  return (
    <figure className="min-w-0 border-border border-y py-5">
      <figcaption className="text-lg font-semibold">{example.title}</figcaption>
      <div className="mt-4 grid grid-cols-[1.5fr_1fr] items-center gap-4">
        <div>
          <p className="text-[0.6rem] font-bold tracking-wider text-muted-foreground">
            {example.inputLabel}
          </p>
          <CdnImage
            alt={example.gridAlt}
            className="mt-3 w-full rounded-xl border border-border bg-muted/40"
            height={512}
            src={example.grid}
            width={1024}
          />
        </div>
        <div>
          <p className="text-[0.6rem] font-bold tracking-wider text-muted-foreground">
            {example.outputLabel}
          </p>
          <div className="mt-3 aspect-square overflow-hidden rounded-xl border border-border bg-muted/40">
            <CdnImage
              alt={example.previewAlt}
              className="sprite-walk-strip h-auto w-[800%] max-w-none"
              data-playing={playing}
              height={256}
              src={example.strip}
              width={2048}
            />
          </div>
          <button
            className={`${FOCUS_RING} mt-2 min-h-9 rounded-full border border-border px-3 text-xs`}
            onClick={() => setPlaying((value) => !value)}
            type="button"
          >
            {playing ? example.pauseExample : example.playExample}
          </button>
        </div>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">{example.specs}</p>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{example.caption}</p>
      <div className="mt-4 border-t border-border pt-3">
        <p className="text-[0.6rem] font-bold tracking-wider">{example.localLabel}</p>
        <p className="mt-1 text-xs text-muted-foreground">{example.localNote}</p>
      </div>
    </figure>
  );
}

export function SpriteSheetImportGuide() {
  return (
    <section
      className="mt-8 min-w-0 border-border border-t pt-8"
      aria-labelledby="sprite-import-heading"
    >
      <h2 className="text-2xl font-semibold" id="sprite-import-heading">
        {example.guideTitle}
      </h2>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">{example.guideIntro}</p>
      <ol className="mt-6 grid gap-6 md:grid-cols-3">
        {example.steps.map((step) => (
          <li key={step.title}>
            <h3 className="font-semibold text-sm">{step.title}</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.body}</p>
          </li>
        ))}
      </ol>
      <details className="mt-6 rounded-xl border border-border p-4">
        <summary className="cursor-pointer font-medium text-sm">
          Phaser 3 · preload() + create()
        </summary>
        <pre className="mt-4 overflow-x-auto rounded-lg bg-muted/50 p-4 text-xs leading-6">
          <code>{example.code}</code>
        </pre>
        <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">{example.caveat}</p>
        <a
          className={`${FOCUS_RING} mt-3 inline-block text-sm underline underline-offset-4`}
          href={example.docsUrl}
          rel="noreferrer"
          target="_blank"
        >
          {example.docsLabel}
        </a>
      </details>
    </section>
  );
}
