import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { DisclosureIcon } from "@/components/public/disclosure-icon";
import {
  LayerizeExampleCard,
  LayerizeProofStrip,
  layerizeManifest,
} from "@/components/public/layerize-example";
import { LayerizeInteractiveTool } from "@/components/public/layerize-interactive-tool";
import {
  createPublicLocaleLinks,
  getLocalizedCanonical,
  getPublicLocale,
  getPublicRoute,
} from "@/lib/public-locale";
import { briaAdDelayerCopy } from "../../../marketing/data/locales/bria-ad-delayer";
import {
  getImageLayerSeparatorCopy,
  getSeedreamLayerizeCopy,
  type ImageLayerSeparatorCopy,
  type SeedreamLayerizeCopy,
} from "../../../marketing/data/locales/layerize";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import {
  createBreadcrumbJsonLd,
  createFaqJsonLd,
  type JsonLd,
} from "../../../marketing/lib/page-meta";
import { siteUrl } from "../../../marketing/lib/routes";

const IMAGE_PATH = "/image-layer-separator";
const MODEL_PATH = "/seedream-5-pro-layerize";
const MODEL_EXAMPLE_IDS = [
  "watch-still-life",
  "creative-workspace",
  "great-wave",
  "apollo-11",
] as const;
const modelLayerizeExamples = MODEL_EXAMPLE_IDS.flatMap((id) => {
  const example = layerizeManifest.find((item) => item.id === id);
  return example ? [example] : [];
});
const toolLayerizeExample =
  layerizeManifest.find((item) => item.id === "skincare-reflections") ?? layerizeManifest[0];
const testedLayerCount = layerizeManifest.reduce((total, example) => total + example.layerCount, 0);
const modelTestedLayerCount = modelLayerizeExamples.reduce(
  (total, example) => total + example.layerCount,
  0,
);

function examplesForToolPage() {
  return toolLayerizeExample ? [toolLayerizeExample] : [];
}

function isModelPath(pathname: string) {
  return getPublicRoute(pathname) === MODEL_PATH;
}

function getPage(pathname: string) {
  const locale = getPublicLocale(pathname);
  return isModelPath(pathname)
    ? { copy: getSeedreamLayerizeCopy(locale), path: MODEL_PATH }
    : { copy: getImageLayerSeparatorCopy(locale), path: IMAGE_PATH };
}

export const handle = { indexable: true };
export const meta: MetaFunction = ({ location }) => {
  const page = getPage(location.pathname);
  const canonical = getLocalizedCanonical(page.path, location.pathname);
  const image = marketingAssetUrl("/seedream-layerize/og-layerize.webp");
  return [
    { title: page.copy.seoTitle },
    { name: "description", content: page.copy.seoDescription },
    { property: "og:title", content: page.copy.seoTitle },
    { property: "og:description", content: page.copy.seoDescription },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "Berryon" },
    { property: "og:url", content: canonical },
    { property: "og:image", content: image },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: image },
    ...createPublicLocaleLinks(page.path, location.pathname),
  ];
};

function Schema({
  description,
  faqs,
  locale,
  modelPage,
  url,
}: {
  description: string;
  faqs: readonly { answer: string; question: string }[];
  locale: ReturnType<typeof getPublicLocale>;
  modelPage: boolean;
  url: string;
}) {
  const jsonLd: JsonLd[] = [
    createBreadcrumbJsonLd(
      [
        {
          name: modelPage
            ? getSeedreamLayerizeCopy(locale).h1Lead
            : getImageLayerSeparatorCopy(locale).h1Lead,
          path: modelPage ? MODEL_PATH : IMAGE_PATH,
        },
      ],
      locale,
    ),
    createFaqJsonLd(faqs),
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      "@id": `${url}#${modelPage ? "layerize" : "software"}`,
      name: modelPage ? "Seedream 5.0 Pro Layerize in Berryon" : "Berryon AI Image Layer Separator",
      applicationCategory: "DesignApplication",
      operatingSystem: "Web",
      url,
      description,
      featureList: modelPage
        ? [
            "AI image layer separation",
            "One base image plus up to 16 transparent PNG layers",
            "Transparent foreground layers",
            "Reconstructed background layer",
            "Individual PNG layer downloads",
            "ZIP archive download",
            "Editable canvas placement",
          ]
        : [
            "AI layer extraction from flat images",
            "Automatic semantic layer count",
            "Transparent PNG foreground layers",
            "Reconstructed background layer",
            "Individual layer downloads",
            "ZIP archive with layer manifest",
            "Editable canvas placement",
          ],
      ...(modelPage
        ? {
            citation: [
              "https://seed.bytedance.com/en/seedream5_0_pro",
              "https://docs.apimart.ai/cn/api-reference/images/seedream-5-0-pro/generation",
            ],
          }
        : {}),
      potentialAction: {
        "@type": "CreateAction",
        target: `${siteUrl(getLocalizedPath(IMAGE_PATH, locale))}#try-layerize`,
      },
    },
    ...(modelPage
      ? [
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            "@id": `${url}#real-tests`,
            name: "Seedream 5.0 Pro Layerize real test results",
            numberOfItems: modelLayerizeExamples.length,
            itemListElement: modelLayerizeExamples.map((example, index) => ({
              "@type": "ListItem",
              position: index + 1,
              item: {
                "@type": "ImageObject",
                name: example.title,
                description: `${example.category} split into ${example.layerCount} editable layers.`,
                contentUrl: new URL(marketingAssetUrl(example.source), siteUrl("/")).href,
                creditText: example.sourceCredit,
                acquireLicensePage: example.sourcePage,
                license: example.sourceLicense,
                representativeOfPage: index === 0,
              },
            })),
          },
        ]
      : [
          {
            "@context": "https://schema.org",
            "@type": "HowTo",
            name: getImageLayerSeparatorCopy(locale).workflowTitle,
            step: getImageLayerSeparatorCopy(locale).workflowSteps.map(([name, text]) => ({
              "@type": "HowToStep",
              name,
              text,
            })),
          },
        ]),
  ];
  return (
    <script
      // biome-ignore lint/security/noDangerouslySetInnerHtml: static schema data
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(jsonLd),
      }}
      type="application/ld+json"
    />
  );
}

function FaqSection({
  body,
  chips,
  eyebrow,
  faqs,
  title,
}: {
  body: string;
  chips: readonly string[];
  eyebrow: string;
  faqs: readonly { answer: string; question: string }[];
  title: string;
}) {
  return (
    <section
      className="relative overflow-hidden border-border/75 border-t py-14 md:py-24"
      data-testid="faq-block"
    >
      <div className="relative mx-auto grid w-full max-w-352 gap-5 px-4 md:gap-8 md:px-6 lg:grid-cols-[0.72fr_1.28fr] lg:gap-12">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
            {eyebrow}
          </p>
          <h2 className="mt-4 max-w-md font-serif text-3xl leading-none tracking-[-0.04em] sm:text-4xl md:text-5xl">
            {title}
          </h2>
          <p className="mt-5 max-w-md text-muted-foreground text-sm leading-6">{body}</p>
          <div className="mt-7 grid gap-2 text-sm">
            {chips.map((chip) => (
              <span
                className="border-border/75 border-t pt-2 text-muted-foreground leading-6"
                key={chip}
              >
                {chip}
              </span>
            ))}
          </div>
        </div>
        <div className="border-border/75 border-t">
          {faqs.map((faq, index) => (
            <details
              className="group border-border/75 border-b transition duration-300 open:bg-card/25 hover:bg-muted/25 focus-within:bg-muted/25"
              key={faq.question}
              open={index === 0}
            >
              <summary className="min-h-14 cursor-pointer list-none py-4 font-medium text-foreground outline-hidden transition focus-visible:ring-2 focus-visible:ring-foreground/35 focus-visible:ring-offset-2 focus-visible:ring-offset-background md:px-5 [&::-webkit-details-marker]:hidden">
                <span className="flex items-center justify-between gap-3 sm:gap-5">
                  <span className="leading-6 wrap-break-word">{faq.question}</span>
                  <DisclosureIcon />
                </span>
              </summary>
              <p className="max-w-3xl pb-5 text-muted-foreground text-sm leading-6 wrap-break-word md:px-5">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

type ExamplesProps =
  | { copy: ImageLayerSeparatorCopy; modelPage?: false }
  | { copy: SeedreamLayerizeCopy; modelPage: true };

function Examples(props: ExamplesProps) {
  const eyebrow = props.modelPage ? props.copy.testsEyebrow : props.copy.outputEyebrow;
  const title = props.modelPage
    ? `${modelLayerizeExamples.length} ${props.copy.testsCountLabel}. ${modelTestedLayerCount} ${props.copy.testsLayersLabel}.`
    : props.copy.outputTitle;
  const body = props.modelPage
    ? `${props.copy.testsBodyBefore} seedream-5-0-pro ${props.copy.testsBodyAfter}`
    : props.copy.outputBody;
  const examples = props.modelPage ? modelLayerizeExamples : examplesForToolPage();
  const cards = (
    <div className={props.modelPage ? "grid gap-10" : "mt-12 grid gap-10 md:mt-16"}>
      {examples.map((example, index) => (
        <div key={example.id}>
          {props.modelPage ? (
            <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_minmax(0,2fr)] sm:items-end">
              <p className="font-serif text-3xl text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </p>
              <p className="max-w-3xl text-muted-foreground text-sm leading-6">
                {props.copy.exampleNotes[example.id as keyof typeof props.copy.exampleNotes]}
              </p>
            </div>
          ) : null}
          <LayerizeExampleCard
            eager={index === 0}
            example={example}
            labels={props.modelPage ? props.copy.cardLabels : undefined}
          />
        </div>
      ))}
    </div>
  );
  if (props.modelPage) {
    return (
      <section
        className="mx-auto w-full max-w-352 px-4 py-12 md:px-6 md:py-16"
        data-testid="layerize-examples"
        id="real-layerize-tests"
      >
        <div className="grid gap-10 lg:grid-cols-[0.56fr_1.44fr] lg:items-start">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {eyebrow}
            </p>
            <h2 className="mt-4 font-serif text-4xl leading-none md:text-5xl">{title}</h2>
            <p className="mt-5 max-w-md text-muted-foreground leading-7">{body}</p>
          </div>
          {cards}
        </div>
      </section>
    );
  }
  return (
    <section
      className="mx-auto w-full max-w-352 px-4 py-16 md:px-6 md:py-24"
      data-testid="layerize-examples"
      id="layer-output"
    >
      <div className="grid gap-6 lg:grid-cols-[0.78fr_1.22fr] lg:items-end">
        <div>
          <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
            {eyebrow}
          </p>
          <h2 className="mt-4 font-serif text-4xl leading-none md:text-6xl">{title}</h2>
        </div>
        <p className="max-w-2xl text-muted-foreground leading-7 lg:justify-self-end">{body}</p>
      </div>
      {cards}
    </section>
  );
}

function ProofHandoff({ copy, href }: { copy: SeedreamLayerizeCopy; href: string }) {
  return (
    <section
      className="mx-auto w-full max-w-352 px-4 pb-4 md:px-6"
      data-testid="layerize-proof-handoff"
    >
      <div className="flex flex-col gap-6 rounded-3xl border border-border bg-card px-6 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="max-w-2xl">
          <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
            {copy.proofHandoffEyebrow}
          </p>
          <h2 className="mt-3 font-serif text-3xl leading-tight md:text-4xl">
            {copy.proofHandoffTitle}
          </h2>
          <p className="mt-3 text-muted-foreground text-sm leading-7">{copy.proofHandoffBody}</p>
        </div>
        <a
          className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-primary px-6 py-2 text-center font-medium text-primary-foreground text-sm"
          href={href}
        >
          {copy.proofHandoffCta}
        </a>
      </div>
    </section>
  );
}

function CloseSection({
  body,
  cta,
  href = "#try-layerize",
  eyebrow,
  title,
}: {
  body: string;
  cta: string;
  href?: string;
  eyebrow: string;
  title: string;
}) {
  return (
    <section className="px-4 py-16 text-center md:px-6 md:py-24">
      <div className="mx-auto max-w-175">
        <p className="text-[13px] text-muted-foreground">{eyebrow}</p>
        <h2 className="mt-3 font-serif text-3xl leading-tight md:text-4xl">{title}</h2>
        <p className="mt-5 text-muted-foreground leading-7">{body}</p>
        <a
          className="mt-8 inline-flex min-h-11 items-center rounded-full bg-primary px-6 py-2 text-center font-medium text-primary-foreground text-sm"
          href={href}
        >
          {cta}
        </a>
      </div>
    </section>
  );
}

function ImageLayerSeparatorPage({ pathname }: { pathname: string }) {
  const locale = getPublicLocale(pathname);
  const copy = getImageLayerSeparatorCopy(locale);
  const stats = copy.stats.map(([value, label, detail]) => [
    value === "tested" ? String(testedLayerCount) : value,
    label,
    detail,
  ]);
  return (
    <>
      <Schema
        description={copy.seoDescription}
        faqs={copy.faqs}
        locale={getPublicLocale(pathname)}
        modelPage={false}
        url={getLocalizedCanonical(IMAGE_PATH, pathname)}
      />
      <section className="mx-auto w-full max-w-175 px-4 pt-8 pb-0 text-center md:pt-10">
        <p className="text-[13px] text-muted-foreground">{copy.eyebrow}</p>
        <h1 className="mt-4 text-balance font-serif text-4xl leading-tight md:text-5xl">
          {copy.h1Lead}
          <span className="mt-2 block">{copy.h1Accent}</span>
        </h1>
        <p className="mt-5 text-pretty text-muted-foreground leading-7">{copy.lede}</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <a
            className="rounded-full bg-primary px-6 py-3 text-primary-foreground"
            href="#try-layerize"
          >
            {copy.primaryCta}
          </a>
          <a className="rounded-full border border-border px-6 py-3" href="#layer-output">
            {copy.secondaryCta}
          </a>
        </div>
      </section>
      <LayerizeInteractiveTool locale={locale} presentation="category" />
      <Examples copy={copy} />
      <section className="mx-auto w-full max-w-175 px-4 py-20">
        <div className="grid border-border border-y sm:grid-cols-3">
          {stats.map(([value, label, detail]) => (
            <article className="border-border py-7 sm:px-5 sm:not-last:border-r" key={label}>
              <p className="font-serif text-3xl md:text-4xl">{value}</p>
              <p className="mt-2 font-medium text-sm">{label}</p>
              <p className="mt-1 text-muted-foreground text-xs leading-5">{detail}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="mx-auto w-full max-w-175 px-4 py-20">
        <p className="text-[13px] text-muted-foreground">{copy.whatEyebrow}</p>
        <h2 className="mt-3 font-serif text-3xl leading-tight md:text-4xl">{copy.whatTitle}</h2>
        <div className="mt-10 border-border border-t">
          {copy.whatItems.map((item, index) => (
            <article
              className="grid gap-4 border-border border-b py-8 sm:grid-cols-[4rem_1fr]"
              key={item.title}
            >
              <p className="font-serif text-2xl text-muted-foreground">0{index + 1}</p>
              <div>
                <h3 className="font-serif text-2xl">{item.title}</h3>
                <p className="mt-3 text-muted-foreground text-sm leading-7">{item.body}</p>
                {"linkHref" in item && item.linkHref ? (
                  <a
                    className="mt-4 inline-flex font-medium text-sm hover:underline"
                    href={getLocalizedPath(item.linkHref, locale)}
                  >
                    {item.linkLabel} →
                  </a>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="mx-auto w-full max-w-175 px-4 py-20">
        <p className="text-[13px] text-muted-foreground">{copy.jobsEyebrow}</p>
        <h2 className="mt-3 font-serif text-3xl leading-tight md:text-4xl">{copy.jobsTitle}</h2>
        <div className="mt-10 border-border border-t">
          {copy.jobs.map(([label, body]) => (
            <article className="border-border border-b py-6" key={label}>
              <h3 className="font-serif text-2xl">{label}</h3>
              <p className="mt-3 text-muted-foreground text-sm leading-7">{body}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="mx-auto w-full max-w-175 px-4 py-20">
        <p className="text-[13px] text-muted-foreground">{copy.workflowEyebrow}</p>
        <h2 className="mt-3 font-serif text-3xl leading-tight md:text-4xl">{copy.workflowTitle}</h2>
        <p className="mt-5 text-muted-foreground leading-7">{copy.workflowBody}</p>
        <div className="mt-10 border-border border-t">
          {copy.workflowSteps.map(([title, body], index) => (
            <article
              className="grid gap-4 border-border border-b py-8 sm:grid-cols-[4rem_1fr]"
              key={title}
            >
              <p className="font-serif text-2xl text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </p>
              <div>
                <h3 className="font-serif text-2xl">{title}</h3>
                <p className="mt-3 text-muted-foreground text-sm leading-7">{body}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {copy.workflowLinks.map((link) => (
            <a
              className="font-medium text-sm hover:underline"
              href={getLocalizedPath(link.href, locale)}
              key={link.href}
            >
              {link.label} →
            </a>
          ))}
        </div>
      </section>
      <section className="mx-auto w-full max-w-175 px-4 py-20 text-center">
        <p className="text-[13px] text-muted-foreground">{copy.modelEyebrow}</p>
        <h2 className="mt-3 font-serif text-3xl leading-tight md:text-4xl">{copy.modelTitle}</h2>
        <p className="mt-5 text-muted-foreground leading-7">{copy.modelBody}</p>
        <a
          className="mt-8 inline-flex rounded-full border border-border px-6 py-3"
          href={getLocalizedPath(MODEL_PATH, locale)}
        >
          {copy.modelCta}
        </a>
      </section>
      <section className="mx-auto w-full max-w-175 px-4 py-12">
        <h2 className="font-serif text-3xl">{briaAdDelayerCopy[locale].compareTitle}</h2>
        <p className="mt-4 text-muted-foreground leading-7">
          {briaAdDelayerCopy[locale].briaSummary}
        </p>
        <a
          className="mt-5 inline-flex font-medium underline underline-offset-4"
          href={getLocalizedPath("/bria-ad-delayer", locale)}
        >
          Bria AD Delayer →
        </a>
      </section>
      <FaqSection
        body={copy.faqBody}
        chips={copy.faqChips}
        eyebrow={copy.faqEyebrow}
        faqs={copy.faqs}
        title={copy.faqTitle}
      />
      <CloseSection
        body={copy.closeBody}
        cta={copy.closeCta}
        eyebrow={copy.closeEyebrow}
        title={copy.closeTitle}
      />
    </>
  );
}

function SeedreamLayerizePage({ pathname }: { pathname: string }) {
  const locale = getPublicLocale(pathname);
  const copy = getSeedreamLayerizeCopy(locale);
  const leadExample = modelLayerizeExamples[0];
  const toolHref = getLocalizedPath(`${IMAGE_PATH}?model=seedream-5-pro#try-layerize`, locale);
  const facts = copy.factDetails.map(([value, label, detail]) => [
    value === "tested" ? String(modelTestedLayerCount) : value,
    label,
    value === "tested" ? `${detail} · ${modelLayerizeExamples.length}` : detail,
  ]);
  return (
    <>
      <Schema
        description={copy.seoDescription}
        faqs={copy.faqs}
        locale={getPublicLocale(pathname)}
        modelPage
        url={getLocalizedCanonical(MODEL_PATH, pathname)}
      />
      <section className="relative overflow-hidden px-4 pt-10 pb-4 md:px-6 md:pt-14">
        <div className="relative mx-auto w-full max-w-352">
          <div className="grid items-end gap-8 lg:grid-cols-[1.08fr_0.92fr]">
            <div>
              <p className="inline-flex rounded-full border border-border bg-muted px-3 py-1.5 font-bold text-[0.66rem] text-muted-foreground tracking-[0.16em]">
                {copy.eyebrow}
              </p>
              <h1 className="mt-6 max-w-5xl font-serif text-5xl leading-[0.93] tracking-tighter sm:text-6xl lg:text-[5.7rem]">
                {copy.h1Lead}
                <span className="block text-muted-foreground">{copy.h1Accent}</span>
              </h1>
            </div>
            <div className="max-w-xl lg:justify-self-end">
              <p className="text-muted-foreground text-base leading-7 sm:text-lg sm:leading-8">
                {copy.ledeBefore}{" "}
                <a
                  className="text-foreground underline underline-offset-4"
                  href={getLocalizedPath(IMAGE_PATH, locale)}
                >
                  {copy.ledeLinkLabel}
                </a>
                {copy.ledeAfter}
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <a
                  className="rounded-full bg-primary px-6 py-3 text-primary-foreground"
                  href={toolHref}
                >
                  {copy.primaryCta}
                </a>
                <a
                  className="rounded-full border border-border px-6 py-3"
                  href="#real-layerize-tests"
                >
                  {copy.secondaryCta}
                </a>
              </div>
            </div>
          </div>
          {leadExample ? (
            <LayerizeProofStrip
              example={leadExample}
              labels={{
                background: copy.heroBackgroundLabel,
                layers: copy.heroLayersLabel,
                source: copy.heroSourceLabel,
              }}
            />
          ) : null}
        </div>
      </section>
      <Examples copy={copy} modelPage />
      <ProofHandoff copy={copy} href={toolHref} />
      <section className="mx-auto w-full max-w-352 px-4 py-10 md:px-6 md:py-16">
        <div className="grid border-border border-y sm:grid-cols-3">
          {facts.map(([value, label, detail]) => (
            <article className="border-border py-7 sm:px-6 sm:not-last:border-r" key={label}>
              <p className="font-serif text-4xl md:text-5xl">{value}</p>
              <p className="mt-2 font-medium text-sm">{label}</p>
              <p className="mt-1 text-muted-foreground text-xs leading-5">{detail}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="border-border border-t py-16 md:py-24">
        <div className="mx-auto grid w-full max-w-352 gap-10 px-4 md:px-6 lg:grid-cols-[0.72fr_1.28fr]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {copy.decomposeEyebrow}
            </p>
            <h2 className="mt-4 max-w-lg font-serif text-4xl leading-none md:text-6xl">
              {copy.decomposeTitle}
            </h2>
          </div>
          <div className="border-border border-t">
            {copy.decomposeItems.map((item) => (
              <article
                className="grid gap-4 border-border border-b py-7 sm:grid-cols-[4rem_1fr] sm:py-9"
                key={item.number}
              >
                <p className="font-serif text-2xl text-muted-foreground">{item.number}</p>
                <div>
                  <h3 className="font-serif text-2xl">{item.title}</h3>
                  <p className="mt-3 max-w-2xl text-muted-foreground text-sm leading-7">
                    {item.body}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="border-border border-y py-16 md:py-24">
        <div className="mx-auto grid w-full max-w-352 gap-10 px-4 md:px-6 lg:grid-cols-[0.68fr_1.32fr]">
          <div>
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {copy.limitsEyebrow}
            </p>
            <h2 className="mt-4 font-serif text-4xl leading-none md:text-5xl">
              {copy.limitsTitle}
            </h2>
            <p className="mt-5 max-w-md text-muted-foreground text-sm leading-7">
              {copy.limitsBody}
            </p>
          </div>
          <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2">
            {copy.limits.map((limit) => (
              <article className="bg-card p-6 sm:p-7" key={limit.title}>
                <h3 className="font-serif text-2xl">{limit.title}</h3>
                <p className="mt-3 text-muted-foreground text-sm leading-7">{limit.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto w-full max-w-352 px-4 py-16 md:px-6 md:py-24">
        <div className="grid gap-8 lg:grid-cols-[0.62fr_1.38fr]">
          <div>
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {copy.sourcesEyebrow}
            </p>
            <h2 className="mt-4 font-serif text-4xl leading-none md:text-5xl">
              {copy.sourcesTitle}
            </h2>
          </div>
          <div className="grid border-border border-t sm:grid-cols-2">
            {[
              [
                "BYTEDANCE SEED",
                copy.seedSourceTitle,
                copy.seedSourceBody,
                "https://seed.bytedance.com/en/seedream5_0_pro",
              ],
              [
                "APIMART API",
                copy.apimartSourceTitle,
                copy.apimartSourceBody,
                "https://docs.apimart.ai/cn/api-reference/images/seedream-5-0-pro/generation",
              ],
            ].map(([label, title, body, href]) => (
              <a
                className="border-border border-b py-6 sm:px-6 sm:not-last:border-r"
                href={href}
                key={href}
                rel="noreferrer"
                target="_blank"
              >
                <p className="text-[0.66rem] text-muted-foreground tracking-[0.16em]">{label}</p>
                <h3 className="mt-3 font-serif text-2xl">{title}</h3>
                <p className="mt-3 text-muted-foreground text-sm leading-6">{body}</p>
              </a>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto w-full max-w-175 px-4 py-12">
        <h2 className="font-serif text-3xl">{briaAdDelayerCopy[locale].compareTitle}</h2>
        <p className="mt-4 text-muted-foreground leading-7">
          {briaAdDelayerCopy[locale].briaSummary}
        </p>
        <a
          className="mt-5 inline-flex font-medium underline underline-offset-4"
          href={getLocalizedPath("/bria-ad-delayer", locale)}
        >
          Bria AD Delayer →
        </a>
      </section>
      <FaqSection
        body={copy.faqBody}
        chips={copy.faqChips}
        eyebrow={copy.faqEyebrow}
        faqs={copy.faqs}
        title={copy.faqTitle}
      />
      <CloseSection
        body={copy.closeBody}
        cta={copy.closeCta}
        href={getLocalizedPath(`${IMAGE_PATH}?model=seedream-5-pro#try-layerize`, locale)}
        eyebrow={copy.closeEyebrow}
        title={copy.closeTitle}
      />
    </>
  );
}

export default function LayerizePage() {
  const { pathname } = useLocation();
  const modelPage = isModelPath(pathname);
  return (
    <div className="marketing-light min-h-screen bg-background text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        {modelPage ? (
          <SeedreamLayerizePage pathname={pathname} />
        ) : (
          <ImageLayerSeparatorPage pathname={pathname} />
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
