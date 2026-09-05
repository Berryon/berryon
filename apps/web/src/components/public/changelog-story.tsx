import { CdnImage } from "@/components/common/cdn-image";
import { ImageComparisonSlider } from "@/components/public/image-comparison-slider";
import type {
  ChangelogStory as ChangelogStoryData,
  StoryImage,
} from "../../../marketing/data/changelog-story";

function imageProps(image: StoryImage) {
  return {
    height: image.height,
    loading: "lazy" as const,
    sizes: image.sizes,
    src: image.src,
    srcSet: image.srcSet,
    width: image.width,
  };
}

function workflowClass(index: number) {
  switch (index) {
    case 0:
      return "md:col-start-1 md:row-start-1";
    case 1:
      return "md:col-start-2 md:row-span-2 md:row-start-1 md:flex md:flex-col";
    case 2:
      return "md:col-start-1 md:row-start-2";
    default:
      return "";
  }
}

export function ChangelogStory({
  eager,
  story,
}: {
  eager: boolean;
  story: ChangelogStoryData;
}) {
  return (
    <div className="mt-10 border-border border-y" data-testid="rich-changelog-story">
      <figure className="py-5" data-testid="changelog-story-lead">
        <div className="aspect-16/10 overflow-hidden rounded-md bg-muted">
          <CdnImage
            {...imageProps(story.lead)}
            alt={story.lead.alt.en}
            className="h-full w-full object-cover object-[center_68%]"
            fetchPriority={eager ? "high" : "auto"}
            loading={eager ? "eager" : "lazy"}
          />
        </div>
        {story.lead.caption ? (
          <figcaption className="mt-3 flex items-center justify-between gap-4 text-muted-foreground text-xs">
            <span>{story.lead.caption.en}</span>
            <span aria-hidden="true" className="h-px flex-1 bg-border" />
            <span>BERRYON</span>
          </figcaption>
        ) : null}
      </figure>

      {story.sections.map((section) => (
        <section className="border-border border-t py-11 md:py-14" key={section.title.en}>
          <div className="grid gap-4 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:gap-8">
            <div>
              <p className="font-semibold text-[0.68rem] text-muted-foreground">
                {section.eyebrow.en}
              </p>
              <h3 className="mt-3 font-serif text-3xl leading-tight tracking-normal">
                {section.title.en}
              </h3>
            </div>
            <p className="text-muted-foreground text-sm leading-7 md:pt-6">{section.body.en}</p>
          </div>

          {section.kind === "gallery" ? (
            <div
              className="mt-8 grid gap-4 sm:grid-cols-3"
              data-testid="changelog-midjourney-gallery"
            >
              {section.images.map((image) => (
                <figure
                  className="min-w-0 overflow-hidden rounded-md border border-border bg-card"
                  key={image.src}
                >
                  <div className="aspect-square overflow-hidden">
                    <CdnImage
                      {...imageProps(image)}
                      alt={image.alt.en}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  {image.caption ? (
                    <figcaption className="border-border border-t px-3 py-3 font-medium text-foreground text-xs leading-5">
                      {image.caption.en}
                    </figcaption>
                  ) : null}
                </figure>
              ))}
            </div>
          ) : null}

          {section.kind === "workflow" ? (
            <div
              className="mt-8 grid gap-4 md:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] md:grid-rows-2"
              data-testid="changelog-seedream-workflow"
            >
              {section.steps.map((step, index) => (
                <figure
                  className={`min-w-0 overflow-hidden rounded-md border border-border bg-card ${workflowClass(index)}`}
                  key={step.label.en}
                >
                  <figcaption className="border-border border-b px-3 py-3 font-medium text-foreground text-xs leading-5">
                    {step.label.en}
                  </figcaption>
                  <div
                    className={
                      index === 1
                        ? "h-full overflow-hidden bg-black/25"
                        : "aspect-4/3 overflow-hidden bg-black/25"
                    }
                  >
                    <CdnImage
                      {...imageProps(step.image)}
                      alt={step.image.alt.en}
                      className="h-full w-full object-contain"
                    />
                  </div>
                </figure>
              ))}
            </div>
          ) : null}

          {section.kind === "comparison" ? (
            <div className="mt-8">
              <ImageComparisonSlider
                after={imageProps(section.after)}
                afterLabel={section.afterLabel.en}
                ariaLabel={section.ariaLabel.en}
                before={imageProps(section.before)}
                beforeLabel={section.beforeLabel.en}
                testId="changelog-seedream-comparison"
              />
            </div>
          ) : null}
        </section>
      ))}

      <div className="border-border border-t py-8">
        <a
          className="group inline-flex min-h-11 items-center gap-3 font-semibold underline decoration-border underline-offset-8 hover:decoration-foreground"
          href="/canvas/new"
        >
          {story.cta.en}
          <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">
            →
          </span>
        </a>
      </div>
    </div>
  );
}
