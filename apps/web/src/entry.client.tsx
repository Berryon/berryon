import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";
import { initSentry } from "@/lib/sentry";
import { rememberServerScreen } from "./components/common/loader-timing";
import { i18nReady } from "./i18n";

void initSentry();

async function hydrate() {
  await i18nReady;
  rememberServerScreen();
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
  );
}

void hydrate();
