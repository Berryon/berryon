import { CdnImage } from "@/components/common/cdn-image";
import type { BrowserImageToolProof } from "../../data/browser-image-tools";

export function BrowserImageToolProofGallery({
  eyebrow,
  note,
  proofs,
  title,
}: {
  eyebrow: string;
  note: string;
  proofs: readonly BrowserImageToolProof[];
  title: string;
}) {
  return (
    <section aria-labelledby="browser-image-tool-proof-title" className="mt-12">
      <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">{eyebrow}</p>
      <h2 className="mt-3 max-w-3xl text-3xl md:text-4xl" id="browser-image-tool-proof-title">
        {title}
      </h2>
      <div className="mt-6 grid border-border/75 border-t md:grid-cols-2">
        {proofs.map((proof, index) => (
          <figure
            className="border-border/75 border-b py-6 md:px-5 md:odd:border-r"
            data-testid="browser-image-tool-proof"
            key={proof.id}
          >
            <div className="flex items-center gap-3 font-bold text-[0.68rem] text-muted-foreground tracking-[0.16em]">
              <span>{proof.sourceLabel}</span>
              <span aria-hidden="true">→</span>
              <span>{proof.outputLabel}</span>
            </div>
            <CdnImage
              alt={proof.alt}
              className="mt-4 aspect-3/2 w-full rounded-xl border border-border bg-background object-contain"
              height={proof.height}
              loading={index === 0 ? "eager" : "lazy"}
              src={proof.src}
              width={proof.width}
            />
            <figcaption className="mt-3">
              <p className="font-semibold text-sm">{proof.title}</p>
              <p className="mt-1 text-muted-foreground text-sm leading-6">{proof.caption}</p>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-4 max-w-3xl text-muted-foreground text-sm leading-6">{note}</p>
    </section>
  );
}
