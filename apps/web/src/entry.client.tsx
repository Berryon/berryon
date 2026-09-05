import { initSentry } from "@/lib/sentry";
import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";
import { i18nReady } from "./i18n";

void initSentry();

async function hydrate() {
  await i18nReady;
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
  );
}

void hydrate();
