import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { ToolDiscovery } from "@/components/public/tool-discovery";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { toolDiscoveryCopy } from "../../../marketing/data/locales/tool-discovery";

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = toolDiscoveryCopy[getPublicLocale(args.location.pathname)];
  return createPublicPageMeta({
    canonicalPath: "/tools",
    description: copy.seoDescription,
    title: copy.seoTitle,
  })(args);
};

export default function ToolsPage() {
  const locale = getPublicLocale(useLocation().pathname);
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <ToolDiscovery locale={locale} mode="directory" />
      </main>
      <PublicFooter />
    </div>
  );
}
