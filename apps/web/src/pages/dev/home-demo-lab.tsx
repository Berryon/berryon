import { useEffect } from "react";
import { i18n } from "@/i18n";
import { HomeDemo } from "../../../marketing/components/marketing/home-demo/HomeDemo";

/**
 * Dev preview and film/still capture target for the homepage demo.
 * `?locale=zh-CN` switches copy and app language; `?film=1` runs on the capture script's virtual
 * clock; `?at=23000` holds one moment of the script; `?still=start|board` holds a poster moment;
 * `?footage=1` renders the bare app at 1:1 at the top-left for film footage capture.
 */
export function HomeDemoLabPage() {
  const params = new URLSearchParams(window.location.search);
  const locale = params.get("locale") === "zh-CN" ? "zh-CN" : "en";
  const film = params.get("film") === "1";
  const stillParam = params.get("still");
  const still = stillParam === "start" || stillParam === "board" ? stillParam : undefined;
  const at = params.has("at") ? Number(params.get("at")) : undefined;
  const footage = params.get("footage") === "1";

  // Public pages set the app language from the URL; this dev route has to do it itself.
  useEffect(() => {
    void i18n.changeLanguage(locale);
  }, [locale]);

  if (footage) {
    return (
      <div className="fixed top-0 left-0" style={{ width: 1440, height: 900 }}>
        <HomeDemo locale={locale} film={film} at={at} footage />
      </div>
    );
  }

  return (
    <div className="marketing-light flex min-h-dvh items-center justify-center bg-[radial-gradient(120%_80%_at_50%_0%,#f4e3bf_0%,#f6f3ee_55%,#eef0f4_100%)] p-10">
      <HomeDemo
        locale={locale}
        film={film}
        at={at}
        still={still}
        className="w-full max-w-[1280px]"
      />
    </div>
  );
}
