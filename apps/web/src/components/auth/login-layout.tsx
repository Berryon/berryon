import type { ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { normalizeLanguage } from "@/i18n/language";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { Logo } from "../common/logo";

import { LoginShowcase } from "./login-showcase";
import "./login-showcase.css";

export function LoginLayout({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const { i18n } = useTranslation("auth");
  const locale = normalizeLanguage(i18n.resolvedLanguage);
  const legalLink =
    "text-foreground underline decoration-muted-foreground/60 underline-offset-4 hover:decoration-foreground focus-visible:outline-ring";
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="grid min-h-svh bg-background text-foreground md:grid-cols-2"
    >
      <LoginShowcase />
      <section className="flex flex-col px-6 py-8 sm:px-10 md:col-start-2 md:row-start-1 lg:px-14 lg:py-12">
        <a href="/" aria-label="Berryon" className="w-fit rounded-md focus-visible:outline-ring">
          <Logo size="lg" />
        </a>
        <div className="mx-auto my-auto w-full max-w-sm py-12">
          <h1 className="text-balance text-4xl font-semibold leading-tight tracking-[-0.045em]">
            {title}
          </h1>
          <p className="mt-2 mb-8 text-pretty text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
          {children}
        </div>
        <p className="mx-auto w-full max-w-md text-balance text-center text-xs leading-relaxed text-muted-foreground">
          <Trans
            i18nKey="auth:agreement"
            components={{
              terms: <Link to={getLocalizedPath("/terms", locale)} className={legalLink} />,
              privacy: <Link to={getLocalizedPath("/privacy", locale)} className={legalLink} />,
            }}
          />
        </p>
      </section>
    </main>
  );
}
