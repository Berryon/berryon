import { useTranslation } from "react-i18next";
import { ApiKeyNotice } from "@/components/settings/api-key-notice";
import type { StudioStarter } from "@/components/studio/studio-models";
import type { StudioWelcomeProps } from "@/components/studio/studio-workspace";
import { env } from "@/env";
import { useApiKeyStatus } from "@/hooks/use-api-key-status";
import { runAiStep } from "@/lib/api-keys";
import { useOwnKeys } from "@/lib/billing-mode";
import { useDesktopAccount } from "@/lib/desktop-account";
import { SAMPLE_PROJECTS, sampleProjectHref } from "./sample-projects";

const STARTERS: readonly StudioStarter[] = [
  {
    kind: "image",
    prompt: {
      en: "A ceramic mug on a sunlit windowsill, soft morning shadows, 35mm film look",
      "zh-CN": "窗台上的陶瓷马克杯，清晨斜射的阳光和柔和阴影，35mm 胶片质感",
    },
  },
  {
    kind: "video",
    prompt: {
      en: "Slow push in on a rainy city street at night, neon reflections, light rain sound",
      "zh-CN": "雨夜的城市街道，镜头缓慢推近，地面映着霓虹，伴着细雨声",
    },
  },
  {
    kind: "agent",
    prompt: {
      en: "Design a launch poster and two social posts for a small coffee brand",
      "zh-CN": "为一个小众咖啡品牌设计一张上新海报和两张社媒配图",
    },
  },
];

const CLOUD_LINK =
  "rounded text-foreground underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

export function HomeWelcome({ locale, onApplyStarter }: StudioWelcomeProps) {
  const { t } = useTranslation(["projects", "common"]);
  const keys = useApiKeyStatus(useOwnKeys());
  const desktopAccount = useDesktopAccount();
  const showKeys = keys !== null && !(keys.chat && keys.media);

  return (
    <div data-home-welcome className="mx-auto my-auto w-full max-w-3xl py-6">
      <h2 className="text-balance text-center text-[22px] font-semibold tracking-tight text-foreground sm:text-[26px]">
        {t("home.title")}
      </h2>

      {showKeys ? (
        <div className="mt-2">
          <ApiKeyNotice {...keys} />
          {!keys.chat && !keys.media ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              {t("home.cloudHint")}{" "}
              {desktopAccount ? (
                <button
                  type="button"
                  onClick={() => void runAiStep("useCloud")}
                  className={CLOUD_LINK}
                >
                  {t("common:aiSteps.useCloud")}
                </button>
              ) : (
                <a
                  href="https://berryon.ai/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={CLOUD_LINK}
                >
                  Berryon Cloud
                </a>
              )}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 grid gap-2.5 sm:grid-cols-3">
        {STARTERS.map((starter) => (
          <button
            key={starter.kind}
            type="button"
            data-studio-starter={starter.kind}
            onClick={() => onApplyStarter(starter)}
            className="rounded-xl bg-white/[0.05] p-3.5 text-left transition-colors hover:bg-white/[0.09] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="block text-xs text-muted-foreground">
              {t(`home.starters.${starter.kind}`)}
            </span>
            <span className="mt-1.5 line-clamp-3 text-[13px] leading-5 text-foreground">
              {starter.prompt[locale]}
            </span>
          </button>
        ))}
      </div>

      {env.VITE_SELF_HOST_MODE ? (
        <section className="mt-8" aria-labelledby="home-samples-title">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h3 id="home-samples-title" className="text-sm font-semibold text-foreground">
              {t("home.samples.title")}
            </h3>
            <p className="text-xs text-muted-foreground">{t("home.samples.subtitle")}</p>
          </div>
          <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {SAMPLE_PROJECTS.map((sample) => (
              <li key={sample.key}>
                <a
                  href={sampleProjectHref(sample.key)}
                  data-home-sample={sample.key}
                  className="group block rounded-xl focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
                >
                  <span className="block aspect-[4/3] overflow-hidden rounded-xl bg-white/[0.05]">
                    <img
                      src={sample.cover}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover transition-opacity group-hover:opacity-85"
                    />
                  </span>
                  <span className="mt-2 block truncate text-[13px] font-medium text-foreground">
                    {sample.title[locale]}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t(`home.samples.${sample.editor}`)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
