import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import type { MarketingToolPage } from "../../../marketing/data";
import { componentCopy } from "../../../marketing/data/locales/components";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

const heroCopy: Record<
  MarketingLocale,
  {
    source: string;
    younger: string;
    older: string;
    note: string;
    sourceAlt: string;
    youngerAlt: string;
    olderAlt: string;
  }
> = {
  en: {
    source: "SOURCE · ADULT",
    younger: "YOUNGER LOOK",
    older: "OLDER LOOK",
    note: "Illustrative age edits, not a prediction of anyone's future appearance.",
    sourceAlt: "Illustrative source portrait of an adult",
    youngerAlt: "Illustrative edit of the same adult with a younger look",
    olderAlt: "Illustrative edit of the same adult with an older look",
  },
  "zh-CN": {
    source: "原图 · 成年人",
    younger: "更年轻的样子",
    older: "更年长的样子",
    note: "创意年龄变化示意图，并非对任何人未来外貌的预测。",
    sourceAlt: "成年人肖像示意原图",
    youngerAlt: "同一位成年人更年轻形象的创意示意图",
    olderAlt: "同一位成年人更年长形象的创意示意图",
  },
  ja: {
    source: "元画像 · 大人",
    younger: "若く見える姿",
    older: "年上に見える姿",
    note: "創作的な年齢編集の参考例で、将来の容姿の予測ではありません。",
    sourceAlt: "大人の肖像の参考元画像",
    youngerAlt: "同じ大人を若く見せた創作的な参考画像",
    olderAlt: "同じ大人を年上に見せた創作的な参考画像",
  },
  ko: {
    source: "원본 · 성인",
    younger: "더 젊은 모습",
    older: "더 나이 든 모습",
    note: "창작용 나이 변화 예시이며 실제 미래 외모를 예측하지 않습니다.",
    sourceAlt: "성인 인물 사진의 예시 원본",
    youngerAlt: "같은 성인을 더 젊게 표현한 창작 예시",
    olderAlt: "같은 성인을 더 나이 들어 보이게 표현한 창작 예시",
  },
};

export function AgeFilterHero({
  page,
  locale,
}: {
  page: MarketingToolPage;
  locale: MarketingLocale;
}) {
  const copy = heroCopy[locale];
  const actions = componentCopy[locale];
  const portraits = [
    { src: "/ai-age-filter/portrait-younger.webp", label: copy.younger, alt: copy.youngerAlt },
    { src: "/ai-age-filter/portrait-source.webp", label: copy.source, alt: copy.sourceAlt },
    { src: "/ai-age-filter/portrait-older.webp", label: copy.older, alt: copy.olderAlt },
  ];
  return (
    <section
      className="mx-auto grid w-full max-w-352 items-center gap-8 px-4 py-10 md:px-6 md:py-16 lg:grid-cols-[0.78fr_1.22fr] lg:gap-12"
      data-testid="age-filter-hero"
    >
      <div>
        <span className="inline-flex rounded-md border border-border bg-muted px-2.5 py-1 font-bold text-[0.68rem] text-muted-foreground">
          {page.primaryKeyword}
        </span>
        <h1 className="mt-5 max-w-2xl font-serif text-5xl leading-[0.95] tracking-[-0.05em] md:text-7xl">
          {page.title}
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground leading-8">{page.description}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button
            asChild
            className="h-11 rounded-full border-0 bg-primary px-5 py-0 font-medium text-primary-foreground text-sm hover:bg-black"
          >
            <a href="#marketing-tool-runner">{actions.marketingToolRunner.generateResult}</a>
          </Button>
          <Button
            asChild
            variant="secondary"
            className="h-11 rounded-full border-0 bg-black/6 px-5 py-0 font-medium text-foreground text-sm hover:bg-black/10"
          >
            <a href="#ai-age-filter-examples">{actions.toolHero.seeExamples}</a>
          </Button>
        </div>
      </div>
      <figure>
        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-border bg-muted/55 p-2 sm:gap-3 sm:p-3">
          {portraits.map((portrait) => (
            <div className="min-w-0" key={portrait.src}>
              <div className="overflow-hidden rounded-xl bg-card">
                <CdnImage
                  alt={portrait.alt}
                  className="aspect-4/5 w-full object-cover"
                  decoding="async"
                  fetchPriority="high"
                  height={875}
                  loading="eager"
                  src={portrait.src}
                  width={700}
                />
              </div>
              <p className="px-1 pt-3 text-center font-semibold text-[0.62rem] leading-tight tracking-[0.08em] sm:text-xs">
                {portrait.label}
              </p>
            </div>
          ))}
        </div>
        <figcaption className="mt-3 text-center text-muted-foreground text-xs leading-5">
          {copy.note}
        </figcaption>
      </figure>
    </section>
  );
}
