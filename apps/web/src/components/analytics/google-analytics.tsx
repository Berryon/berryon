import { env } from "@/env";

export function GoogleAnalytics() {
  const measurementId = env.VITE_GA_MEASUREMENT_ID.trim();
  if (!measurementId) return null;

  return (
    <>
      <script
        async
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`}
      />
      <script
        // biome-ignore lint/security/noDangerouslySetInnerHtml: trusted validated measurement id
        dangerouslySetInnerHTML={{
          __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date());gtag("config",${JSON.stringify(measurementId)},{anonymize_ip:true});`,
        }}
      />
    </>
  );
}
