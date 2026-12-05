import { type MetaFunction, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { getLocalizedCanonical, getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { NormalMapGenerator } from "../../../marketing/components/marketing/NormalMapGenerator";
import { NormalMapLitPreview } from "../../../marketing/components/marketing/NormalMapLitPreview";
import {
  type NormalMapCopy,
  normalMapCopy,
  normalMapExamples,
  normalMapProofs,
  normalMapRoute,
  normalMapStudies,
} from "../../../marketing/data/locales/normal-map";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = normalMapCopy[getPublicLocale(args.location.pathname)];
  return createPublicPageMeta({
    canonicalPath: normalMapRoute,
    description: copy.description,
    imagePath: normalMapProofs[0].lit,
    title: copy.seoTitle,
  })(args);
};

function ProofFigure({
  alt,
  height,
  label,
  src,
  width,
}: {
  alt: string;
  height: number;
  label: string;
  src: string;
  width: number;
}) {
  return (
    <figure>
      <CdnImage
        alt={alt}
        className="aspect-square w-full object-cover"
        height={height}
        src={src}
        width={width}
      />
      <figcaption className="mt-1 text-muted-foreground text-xs">{label}</figcaption>
    </figure>
  );
}

function ProofGrid({ copy }: { copy: NormalMapCopy }) {
  return (
    <div className="mt-8 grid gap-10 md:grid-cols-2">
      {normalMapProofs.map((proof, index) => {
        const material = copy.materials[index];
        const name = material?.name ?? copy.exampleLabels[index] ?? proof.id;
        const caption = material?.caption ?? "";
        const interactive = index === 0;
        return (
          <article data-testid="normal-map-proof" key={proof.id}>
            <div className="grid grid-cols-3 gap-2">
              <ProofFigure
                alt={`${name}, ${copy.photo}`}
                height={proof.sourceHeight}
                label={copy.photo}
                src={proof.src}
                width={proof.sourceWidth}
              />
              <ProofFigure
                alt={`${name}, ${copy.normal}`}
                height={proof.normalHeight}
                label={copy.normal}
                src={proof.normal}
                width={proof.normalWidth}
              />
              {interactive ? (
                <figure>
                  <NormalMapLitPreview
                    albedo={proof.src}
                    alt={`${name}, ${copy.lit}`}
                    fallback={proof.lit}
                    height={proof.sourceHeight}
                    hint={copy.dragHint}
                    normal={proof.normal}
                    width={proof.sourceWidth}
                  />
                  <figcaption className="mt-1 text-muted-foreground text-xs">{copy.lit}</figcaption>
                </figure>
              ) : (
                <ProofFigure
                  alt={`${name}, ${copy.lit}`}
                  height={proof.sourceHeight}
                  label={copy.lit}
                  src={proof.lit}
                  width={proof.sourceWidth}
                />
              )}
            </div>
            <h3 className="mt-3 font-medium">{name}</h3>
            <p className="mt-1 text-muted-foreground text-sm leading-6">{caption}</p>
          </article>
        );
      })}
    </div>
  );
}

function StudyFigure({ alt, label, src }: { alt: string; label: string; src: string }) {
  return (
    <figure>
      <CdnImage
        alt={alt}
        className="aspect-square w-full object-cover"
        height={normalMapStudies.photoHeight}
        loading="lazy"
        src={src}
        width={normalMapStudies.photoWidth}
      />
      <figcaption className="mt-2 text-sm">{label}</figcaption>
    </figure>
  );
}

export default function NormalMapGeneratorPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = normalMapCopy[locale];
  const examples = normalMapExamples.map((example, index) => ({
    ...example,
    label: copy.exampleLabels[index] ?? example.label,
  }));
  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: copy.title,
      description: copy.description,
      url: getLocalizedCanonical(normalMapRoute, pathname),
    },
    createFaqJsonLd(copy.faqs),
  ];
  const studies = [
    { src: normalMapStudies.strengthLow, label: copy.strengthLow },
    { src: normalMapStudies.strengthHigh, label: copy.strengthHigh },
    { src: normalMapStudies.blurOff, label: copy.blurOff },
    { src: normalMapStudies.blurOn, label: copy.blurOn },
  ];
  const engines = [
    { title: copy.blenderTitle, body: copy.blenderBody },
    { title: copy.unityTitle, body: copy.unityBody },
    { title: copy.unrealTitle, body: copy.unrealBody },
  ];
  const related = [
    {
      href: getLocalizedPath("/seamless-texture-generator", locale),
      title: copy.seamlessTitle,
      body: copy.seamlessBody,
    },
    {
      href: getLocalizedPath("/image-tools", locale),
      title: copy.toolsTitle,
      body: copy.toolsBody,
    },
  ];

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-4 md:px-6">
        <section className="max-w-3xl py-12 md:py-16">
          <p className="font-medium text-muted-foreground text-xs tracking-widest">
            {copy.eyebrow}
          </p>
          <h1 className="mt-5 text-balance font-serif text-4xl leading-[1.1] sm:text-5xl md:text-6xl">
            {copy.title}
          </h1>
          <p className="mt-6 text-base text-muted-foreground leading-8">{copy.description}</p>
          <Button asChild className="mt-7 rounded-full px-6">
            <a href="#generator">{copy.start}</a>
          </Button>
        </section>

        <section aria-labelledby="normal-map-proofs" className="pb-14">
          <h2 className="font-serif text-3xl" id="normal-map-proofs">
            {copy.proofTitle}
          </h2>
          <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">{copy.proofNote}</p>
          <p className="mt-2 text-muted-foreground text-xs">{copy.dragHint}</p>
          <ProofGrid copy={copy} />
        </section>

        <NormalMapGenerator copy={copy} examples={examples} key={pathname} />

        <section aria-labelledby="normal-map-steps" className="py-12 md:py-16">
          <h2 className="font-serif text-3xl" id="normal-map-steps">
            {copy.stepsTitle}
          </h2>
          <ol className="mt-7 grid gap-8 md:grid-cols-3">
            {copy.steps.map((step, index) => (
              <li key={step.title}>
                <p className="text-muted-foreground text-xs">0{index + 1}</p>
                <h3 className="mt-2 font-medium">{step.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="normal-map-settings" className="pb-12 md:pb-16">
          <h2 className="font-serif text-3xl" id="normal-map-settings">
            {copy.settingsTitle}
          </h2>
          <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
            {copy.settingsBody}
          </p>
          <div className="mt-7 grid grid-cols-2 gap-4 md:grid-cols-4">
            {studies.map((study) => (
              <StudyFigure alt={study.label} key={study.src} label={study.label} src={study.src} />
            ))}
          </div>
        </section>

        <section aria-labelledby="normal-map-convention" className="pb-12 md:pb-16">
          <h2 className="font-serif text-3xl" id="normal-map-convention">
            {copy.conventionTitle}
          </h2>
          <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
            {copy.conventionBody}
          </p>
          <div className="mt-7 grid gap-8 md:grid-cols-2">
            {[
              {
                label: copy.opengl,
                normal: normalMapStudies.openglNormal,
                green: normalMapStudies.openglGreen,
                lit: normalMapStudies.openglLit,
              },
              {
                label: copy.directx,
                normal: normalMapStudies.directxNormal,
                green: normalMapStudies.directxGreen,
                lit: normalMapStudies.directxLit,
              },
            ].map((column) => (
              <div key={column.label}>
                <h3 className="font-medium">{column.label}</h3>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <ProofFigure
                    alt={`${column.label}, ${copy.normal}`}
                    height={normalMapStudies.normalHeight}
                    label={copy.normal}
                    src={column.normal}
                    width={normalMapStudies.normalWidth}
                  />
                  <ProofFigure
                    alt={`${column.label}, ${copy.green}`}
                    height={normalMapStudies.normalHeight}
                    label={copy.green}
                    src={column.green}
                    width={normalMapStudies.normalWidth}
                  />
                  <ProofFigure
                    alt={`${column.label}, ${copy.lit}`}
                    height={normalMapStudies.photoHeight}
                    label={copy.lit}
                    src={column.lit}
                    width={normalMapStudies.photoWidth}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="normal-map-engines" className="pb-12 md:pb-16">
          <h2 className="font-serif text-3xl" id="normal-map-engines">
            {copy.enginesTitle}
          </h2>
          <div className="mt-7 grid gap-8 md:grid-cols-3">
            {engines.map((engine) => (
              <div key={engine.title}>
                <h3 className="font-medium">{engine.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{engine.body}</p>
              </div>
            ))}
          </div>
          <a
            className="mt-5 inline-block text-foreground text-sm underline underline-offset-4"
            href="https://docs.blender.org/manual/en/latest/render/shader_nodes/displacement/normal_map.html"
          >
            {copy.blenderLink}
          </a>
        </section>

        <section aria-labelledby="normal-map-faq" className="pb-12 md:pb-16">
          <h2 className="font-serif text-3xl" id="normal-map-faq">
            {copy.faqTitle}
          </h2>
          <div className="mt-6 divide-y divide-border border-border border-t">
            {copy.faqs.map((faq) => (
              <div className="py-4" key={faq.question}>
                <h3 className="font-medium text-sm">{faq.question}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="normal-map-related" className="pb-16">
          <h2 className="font-serif text-3xl" id="normal-map-related">
            {copy.relatedTitle}
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {related.map((item) => (
              <a
                className="rounded-2xl border border-border p-5 transition hover:bg-muted/40"
                href={item.href}
                key={item.href}
              >
                <h3 className="font-medium">{item.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{item.body}</p>
              </a>
            ))}
          </div>
        </section>
      </main>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static localized schema, no user input
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />
      <PublicFooter />
    </div>
  );
}
