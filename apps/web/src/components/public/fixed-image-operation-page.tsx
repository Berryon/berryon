import { useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { getPublicLocale, getPublicRoute } from "@/lib/public-locale";
import { FixedImageOperationTool } from "../../../marketing/components/marketing/FixedImageOperationTool";
import { getToolPageByRoute, getToolPageBySlug } from "../../../marketing/data";
import { createToolPageJsonLd } from "../../../marketing/lib/tool-page-json-ld";
import { ToolExampleSections } from "./tool-example-sections";
import { RelatedTools, ToolPageFaq } from "./tool-page-footer";
import { ToolStandardSections } from "./tool-standard-sections";

export interface FixedImageOperationPageConfig {
  heroImage: string;
  operation: "remove-background" | "upscale";
}

export function FixedImageOperationPage({ config }: { config: FixedImageOperationPageConfig }) {
  const location = useLocation();
  const locale = getPublicLocale(location.pathname);

  const expectedSlug =
    config.operation === "remove-background" ? "ai-background-remover" : "ai-image-upscaler";
  const routePage = getToolPageByRoute(getPublicRoute(location.pathname), locale);
  const page =
    routePage?.slug === expectedSlug ? routePage : getToolPageBySlug(expectedSlug, locale);

  if (!page) return null;
  const jsonLd = createToolPageJsonLd({
    locale,
    page,
    prompts: [],
    structuredDataMode: "operation",
    usesInlineToolRunner: true,
  });

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <FixedImageOperationTool page={page} locale={locale} />
        <ToolExampleSections page={page} locale={locale} />
        <ToolStandardSections page={page} locale={locale} />
        <ToolPageFaq page={page} locale={locale} />
        <RelatedTools page={page} locale={locale} />
      </main>
      <script
        // biome-ignore lint/security/noDangerouslySetInnerHtml: trusted static schema data
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replaceAll("<", "\\u003c") }}
        type="application/ld+json"
      />
      <PublicFooter />
    </div>
  );
}
