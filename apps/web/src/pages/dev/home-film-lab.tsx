import { useEffect } from "react";
import { i18n } from "@/i18n";
import { HomeFilm } from "../../../marketing/components/marketing/home-demo/film/HomeFilm";

/**
 * Render target for the introducing film (1920×1080, top-left aligned for frame capture).
 * `?locale=zh-CN` switches copy and app language; `?at=12000` holds one film moment.
 */
export function HomeFilmLabPage() {
  const params = new URLSearchParams(window.location.search);
  const locale = params.get("locale") === "zh-CN" ? "zh-CN" : "en";
  const at = params.has("at") ? Number(params.get("at")) : undefined;

  // Public pages set the app language from the URL; this dev route has to do it itself.
  useEffect(() => {
    void i18n.changeLanguage(locale);
  }, [locale]);

  return <HomeFilm locale={locale} at={at} />;
}
