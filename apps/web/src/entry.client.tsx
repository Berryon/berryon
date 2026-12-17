import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";
import { isDemoPath } from "@/lib/routes";
import { initSentry } from "@/lib/sentry";
import { rememberServerScreen } from "./components/common/loader-timing";
import { i18nReady } from "./i18n";

function scheduleSentryInit() {
  const run = () => {
    void initSentry();
  };
  if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(run, { timeout: 2500 });
    return;
  }
  setTimeout(run, 1500);
}

async function hydrate() {
  await i18nReady;
  rememberServerScreen();
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
  );
  if (!isDemoPath(window.location.pathname)) scheduleSentryInit();
}

void hydrate();
