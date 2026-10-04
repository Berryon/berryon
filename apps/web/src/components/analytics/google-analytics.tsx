import { useLayoutEffect, useRef } from "react";
import { env } from "@/env";

type AnalyticsWindow = Window & {
  gtag?: (...args: unknown[]) => void;
};

export function GoogleAnalytics({ disabled = false }: { disabled?: boolean }) {
  const measurementId = env.VITE_GA_MEASUREMENT_ID.trim();
  const wasDisabled = useRef(disabled);
  const disableKey = `ga-disable-${measurementId}`;

  useLayoutEffect(() => {
    if (!measurementId) return;

    const analyticsWindow = window as AnalyticsWindow;
    if (!disabled && wasDisabled.current) {
      analyticsWindow.gtag?.("set", { page_referrer: "" });
    }
    Reflect.set(analyticsWindow, disableKey, disabled);
    wasDisabled.current = disabled;
  }, [disableKey, disabled, measurementId]);

  if (!measurementId) return null;

  if (disabled) {
    return (
      <script
        // biome-ignore lint/security/noDangerouslySetInnerHtml: trusted validated measurement id
        dangerouslySetInnerHTML={{
          __html: `window[${JSON.stringify(disableKey)}]=true;`,
        }}
      />
    );
  }

  const config = {
    anonymize_ip: true,
    ...(wasDisabled.current ? { page_referrer: "" } : {}),
  };

  return (
    <>
      <script
        // biome-ignore lint/security/noDangerouslySetInnerHtml: trusted validated measurement id
        dangerouslySetInnerHTML={{
          __html: `window[${JSON.stringify(disableKey)}]=false;window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments)};window.gtag("js",new Date());window.gtag("config",${JSON.stringify(measurementId)},${JSON.stringify(config)});`,
        }}
      />
      <script
        async
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`}
      />
    </>
  );
}
