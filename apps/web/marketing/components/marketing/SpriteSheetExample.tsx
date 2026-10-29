import { useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { spriteSheetExample as example } from "../../data/sprite-sheet-example";
import { FOCUS_RING } from "./image-tools-ui";

function frameAlt(index: number, total: number) {
  return `Robot walk frame ${index + 1} of ${total}`;
}

export function SpriteSheetExample() {
  const [playing, setPlaying] = useState(false);
  return (
    <figure className="min-w-0 border-border border-y py-5" data-testid="sprite-sheet-proof">
      <figcaption className="text-lg font-semibold">{example.title}</figcaption>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{example.outcome}</p>
      <div className="mt-4">
        <p className="text-[0.6rem] font-bold tracking-wider text-muted-foreground">
          {example.inputLabel}
        </p>
        <div className="mt-2 grid grid-cols-4 gap-1 sm:grid-cols-8">
          {example.frames.map((src, index) => (
            <CdnImage
              alt={frameAlt(index, example.frames.length)}
              className="aspect-square w-full rounded-md border border-border bg-muted/40 object-contain"
              height={256}
              key={src}
              src={src}
              width={256}
            />
          ))}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-[1.35fr_0.8fr] items-start gap-4">
        <div>
          <p className="text-[0.6rem] font-bold tracking-wider text-muted-foreground">
            {example.atlasLabel}
          </p>
          <CdnImage
            alt={example.gridAlt}
            className="mt-2 w-full rounded-xl border border-border bg-muted/40"
            height={512}
            src={example.grid}
            width={1024}
          />
        </div>
        <div>
          <p className="text-[0.6rem] font-bold tracking-wider text-muted-foreground">
            {example.outputLabel}
          </p>
          <div className="mt-2 aspect-square overflow-hidden rounded-xl border border-border bg-muted/40">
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
      <div className="mt-4 border-border border-t pt-3">
        <p className="font-bold text-[0.6rem] tracking-wider">{example.localLabel}</p>
        <p className="mt-1 text-muted-foreground text-xs">{example.localNote}</p>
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
      <nav aria-label="Related tools" className="mt-6 border-border border-t pt-6">
        <h2 className="font-semibold text-lg">{example.relatedTitle}</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-3">
          {example.related.map((item) => (
            <li key={item.href}>
              <a
                className={`${FOCUS_RING} font-semibold text-sm underline underline-offset-4`}
                href={item.href}
              >
                {item.title}
              </a>
              <p className="mt-2 text-muted-foreground text-sm leading-6">{item.body}</p>
            </li>
          ))}
        </ul>
      </nav>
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
