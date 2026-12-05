import { ArrowUpRight, Check, Copy, ShieldCheck } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { Link, type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MarketingSelect } from "@/components/ui/marketing-select";
import { Textarea } from "@/components/ui/textarea";
import { getLocalizedPublicPath, getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { enterpriseCopy } from "../../marketing/data/locales/enterprise";

const PATH = "/enterprise";
const CONTACT_EMAIL = "support@berryon.ai";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const locale = getPublicLocale(args.location.pathname) === "zh-CN" ? "zh-CN" : "en";
  const copy = enterpriseCopy[locale];
  return createPublicPageMeta({
    availableLocales: ["en", "zh-CN"],
    canonicalPath: PATH,
    description: copy.seoDescription,
    title: copy.seoTitle,
  })(args);
};

export default function EnterprisePage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname) === "zh-CN" ? "zh-CN" : "en";
  const copy = enterpriseCopy[locale];

  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [deployment, setDeployment] = useState<string>(
    copy.briefBuilder.deploymentOptions[0].value,
  );
  const [seatTier, setSeatTier] = useState<string>(copy.briefBuilder.seatTierOptions[0].value);
  const [notes, setNotes] = useState("");
  const [copied, setCopied] = useState(false);

  const briefText = useMemo(() => {
    const deploymentLabel =
      copy.briefBuilder.deploymentOptions.find((option) => option.value === deployment)?.label ??
      deployment;
    const seatTierLabel =
      copy.briefBuilder.seatTierOptions.find((option) => option.value === seatTier)?.label ??
      seatTier;
    const fields = copy.briefBuilder.briefFields;

    return [
      copy.briefBuilder.briefHeader,
      `${fields.organization}: ${company.trim() || copy.briefBuilder.notProvided}`,
      `${fields.email}: ${email.trim() || copy.briefBuilder.notProvided}`,
      `${fields.deployment}: ${deploymentLabel}`,
      `${fields.seats}: ${seatTierLabel}`,
      `${fields.notes}: ${notes.trim() || copy.briefBuilder.defaultNotes}`,
    ].join("\n");
  }, [company, copy.briefBuilder, deployment, email, notes, seatTier]);

  const mailtoHref = useMemo(() => {
    const subject = encodeURIComponent(
      `${copy.briefBuilder.emailSubjectPrefix}${company.trim() ? ` — ${company.trim()}` : ""}`,
    );
    const body = encodeURIComponent(briefText);
    return `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
  }, [briefText, company, copy.briefBuilder.emailSubjectPrefix]);

  async function handleCopyBrief() {
    try {
      await navigator.clipboard.writeText(briefText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale={locale} />
      <main
        className="mx-auto w-full max-w-6xl px-4 pt-12 pb-24 sm:px-6"
        id="main-content"
        tabIndex={-1}
      >
        <header className="max-w-4xl">
          <p className="font-medium text-[11px] text-marketing-accent-strong uppercase tracking-[0.22em]">
            {copy.eyebrow}
          </p>
          <h1 className="mt-4 text-balance font-serif text-4xl leading-[1.06] sm:text-5xl md:text-6xl">
            {copy.title}
          </h1>
          <p className="mt-5 max-w-3xl text-pretty text-muted-foreground leading-7">
            {copy.subtitle}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild className="rounded-full" size="lg">
              <a href="#enterprise-brief">{copy.primaryCta}</a>
            </Button>
            <Button asChild className="rounded-full" size="lg" variant="outline">
              <Link to={getLocalizedPublicPath("/compare-pricing", locale)}>
                {copy.secondaryCta}
                <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </header>

        <section
          aria-label={copy.capabilitiesAriaLabel}
          className="mt-14 grid gap-5 md:grid-cols-3"
          data-testid="enterprise-capabilities"
        >
          {copy.cards.map((card) => (
            <article
              className="flex flex-col rounded-2xl border border-border bg-card p-6"
              key={card.title}
            >
              <ShieldCheck aria-hidden="true" className="h-5 w-5 text-marketing-accent-strong" />
              <h2 className="mt-4 font-semibold text-lg tracking-tight">{card.title}</h2>
              <p className="mt-2 text-muted-foreground text-sm leading-6">{card.description}</p>
              <ul className="mt-5 space-y-2.5 text-sm leading-6 text-foreground/90">
                {card.bullets.map((bullet) => (
                  <li className="flex items-start gap-2" key={bullet}>
                    <Check
                      aria-hidden="true"
                      className="mt-1 h-4 w-4 shrink-0 text-marketing-accent-strong"
                      weight="bold"
                    />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>

        <section aria-labelledby="licensing-matrix-title" className="mt-16">
          <p className="font-medium text-[11px] text-marketing-accent-strong uppercase tracking-[0.2em]">
            {copy.licensingMatrix.eyebrow}
          </p>
          <h2 className="mt-2 font-serif text-3xl leading-tight" id="licensing-matrix-title">
            {copy.licensingMatrix.title}
          </h2>
          <p className="mt-2 max-w-3xl text-muted-foreground text-sm leading-6">
            {copy.licensingMatrix.description}
          </p>

          <div
            className="mt-6 overflow-x-auto rounded-2xl border border-border bg-card"
            data-testid="enterprise-license-matrix"
          >
            <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-border border-b bg-muted/35 text-muted-foreground text-xs uppercase tracking-[0.08em]">
                  {copy.licensingMatrix.headers.map((header) => (
                    <th className="px-5 py-3.5 font-medium" key={header} scope="col">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {copy.licensingMatrix.rows.map(([capability, ossValue, enterpriseValue]) => (
                  <tr className="border-border border-b last:border-b-0" key={capability}>
                    <td className="px-5 py-4 font-medium text-foreground">{capability}</td>
                    <td className="px-5 py-4 text-muted-foreground">{ossValue}</td>
                    <td className="px-5 py-4 font-medium text-foreground">{enterpriseValue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section
          aria-labelledby="enterprise-brief-title"
          className="mt-16 scroll-mt-24 rounded-2xl border border-border bg-card p-6 sm:p-8"
          data-testid="enterprise-brief-builder"
          id="enterprise-brief"
        >
          <div className="grid gap-8 lg:grid-cols-2">
            <div>
              <p className="font-medium text-[11px] text-marketing-accent-strong uppercase tracking-[0.2em]">
                {copy.briefBuilder.eyebrow}
              </p>
              <h2 className="mt-2 font-serif text-2xl sm:text-3xl" id="enterprise-brief-title">
                {copy.briefBuilder.title}
              </h2>
              <p className="mt-2 text-muted-foreground text-sm leading-6">
                {copy.briefBuilder.description}
              </p>

              <div className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="enterprise-company">{copy.briefBuilder.companyLabel}</Label>
                    <Input
                      id="enterprise-company"
                      onChange={(event) => setCompany(event.target.value)}
                      placeholder={copy.briefBuilder.companyPlaceholder}
                      value={company}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="enterprise-email">{copy.briefBuilder.emailLabel}</Label>
                    <Input
                      id="enterprise-email"
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder={copy.briefBuilder.emailPlaceholder}
                      type="email"
                      value={email}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="enterprise-deployment">
                      {copy.briefBuilder.deploymentLabel}
                    </Label>
                    <MarketingSelect
                      id="enterprise-deployment"
                      onValueChange={setDeployment}
                      options={copy.briefBuilder.deploymentOptions}
                      value={deployment}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="enterprise-seat-tier">{copy.briefBuilder.seatTierLabel}</Label>
                    <MarketingSelect
                      id="enterprise-seat-tier"
                      onValueChange={setSeatTier}
                      options={copy.briefBuilder.seatTierOptions}
                      value={seatTier}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="enterprise-notes">{copy.briefBuilder.notesLabel}</Label>
                  <Textarea
                    id="enterprise-notes"
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder={copy.briefBuilder.notesPlaceholder}
                    rows={3}
                    value={notes}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-border bg-background p-5">
              <div>
                <p className="font-medium text-muted-foreground text-xs uppercase tracking-[0.14em]">
                  {copy.briefBuilder.previewTitle}
                </p>
                <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/40 p-4 font-mono text-xs leading-6 text-foreground">
                  {briefText}
                </pre>
              </div>

              <div className="mt-5 space-y-3">
                <div className="flex flex-wrap gap-3">
                  <Button
                    className="rounded-full"
                    onClick={() => void handleCopyBrief()}
                    type="button"
                    variant="outline"
                  >
                    <Copy aria-hidden="true" className="h-4 w-4" />
                    {copied ? copy.briefBuilder.copiedButton : copy.briefBuilder.copyButton}
                  </Button>
                  <Button asChild className="rounded-full">
                    <a href={mailtoHref} rel="nofollow">
                      {copy.briefBuilder.mailtoButton}
                      <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
                    </a>
                  </Button>
                </div>
                <p className="text-muted-foreground text-xs leading-5">
                  {copy.briefBuilder.directNote}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="enterprise-faq-title" className="mx-auto mt-16 max-w-3xl">
          <h2 className="font-serif text-3xl leading-tight" id="enterprise-faq-title">
            {copy.faqTitle}
          </h2>
          <dl className="mt-6 space-y-6 border-border border-t pt-6">
            {copy.faqs.map((faq) => (
              <div className="border-border border-b pb-6" key={faq.question}>
                <dt className="font-medium text-foreground">{faq.question}</dt>
                <dd className="mt-2 text-muted-foreground text-sm leading-7">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <PublicFooter locale={locale} />
    </div>
  );
}
