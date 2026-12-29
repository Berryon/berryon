import { ArrowRight } from "@phosphor-icons/react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import type { GenerationsPage } from "@/lib/generations-page";
import type { MarketingLocale } from "@/site/lib/i18n";

export function GenerationsPageLink({
  page,
  locale,
  className,
}: {
  page: GenerationsPage;
  locale: MarketingLocale;
  className?: string;
}) {
  return (
    <Button variant="outline" asChild className={className}>
      <Link to={page.href}>
        {page.linkLabel[locale]}
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </Button>
  );
}
