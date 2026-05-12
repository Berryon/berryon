import { BrandReferenceAssets } from "@/components/brand-kit/brand-reference-assets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { BrandBrief } from "@repo/shared";
import { useTranslation } from "react-i18next";

const LOGO_REFERENCE_TYPES = ["logo"] as const;
const VISUAL_REFERENCE_TYPES = ["product", "mood", "layout", "other"] as const;

function splitLines(value: string) {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

function joinLines(values: string[] | undefined) {
  return (values ?? []).join("\n");
}

function isHexColor(value: string | undefined) {
  return /^#[0-9A-Fa-f]{6}$/.test(value ?? "");
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

interface BrandBriefFormProps {
  brief: BrandBrief;
  onChange: (updater: (current: BrandBrief) => BrandBrief) => void;
  onApplySuggestedSummary?: () => void;
  className?: string;
  layout?: "grid" | "stack";
  showAgentSummary?: boolean;
}

export function BrandBriefForm({
  brief,
  onChange,
  onApplySuggestedSummary,
  className,
  layout = "grid",
  showAgentSummary = true,
}: BrandBriefFormProps) {
  const { t } = useTranslation("canvas");
  const isGrid = layout === "grid";

  return (
    <div className={cn(isGrid ? "grid gap-4 md:grid-cols-2" : "space-y-5", className)}>
      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.identity")}</h2>
        <div className="space-y-4">
          <Field label={t("brandSetup.fields.name")}>
            <Input
              value={brief.identity.name}
              onChange={(event) =>
                onChange((current) => ({
                  ...current,
                  identity: { ...current.identity, name: event.target.value },
                }))
              }
            />
          </Field>
          <Field label={t("brandSetup.fields.positioning")}>
            <Textarea
              value={brief.identity.positioning}
              onChange={(event) =>
                onChange((current) => ({
                  ...current,
                  identity: { ...current.identity, positioning: event.target.value },
                }))
              }
            />
          </Field>
          <Field label={t("brandSetup.fields.audience")}>
            <Input
              value={brief.identity.audience ?? ""}
              onChange={(event) =>
                onChange((current) => ({
                  ...current,
                  identity: { ...current.identity, audience: event.target.value },
                }))
              }
            />
          </Field>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.visual")}</h2>
        <div className="space-y-4">
          <Field label={t("brandSetup.fields.keywords")}>
            <Textarea
              value={joinLines(brief.visualDirection.keywords)}
              onChange={(event) =>
                onChange((current) => ({
                  ...current,
                  visualDirection: {
                    ...current.visualDirection,
                    keywords: splitLines(event.target.value),
                  },
                }))
              }
            />
          </Field>
          <Field label={t("brandSetup.fields.styleSummary")}>
            <Textarea
              value={brief.visualDirection.styleSummary}
              onChange={(event) =>
                onChange((current) => ({
                  ...current,
                  visualDirection: {
                    ...current.visualDirection,
                    styleSummary: event.target.value,
                  },
                }))
              }
            />
          </Field>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.system")}</h2>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <ColorField
              label={t("brandSetup.fields.primaryColor")}
              value={brief.visualDirection.primaryColors[0]?.hex ?? ""}
              placeholder="#F8F5EF"
              onValueChange={(hex) =>
                onChange((current) => ({
                  ...current,
                  visualDirection: {
                    ...current.visualDirection,
                    primaryColors: [{ ...current.visualDirection.primaryColors[0], hex }],
                  },
                }))
              }
            />
            <ColorField
              label={t("brandSetup.fields.secondaryColor")}
              value={brief.visualDirection.secondaryColors[0]?.hex ?? ""}
              placeholder="#9EB7AA"
              onValueChange={(hex) =>
                onChange((current) => ({
                  ...current,
                  visualDirection: {
                    ...current.visualDirection,
                    secondaryColors: [{ ...current.visualDirection.secondaryColors[0], hex }],
                  },
                }))
              }
            />
          </div>
          <Field label={t("brandSetup.fields.typography")}>
            <Textarea
              value={brief.visualDirection.typography.personality}
              onChange={(event) =>
                onChange((current) => ({
                  ...current,
                  visualDirection: {
                    ...current.visualDirection,
                    typography: {
                      ...current.visualDirection.typography,
                      personality: event.target.value,
                    },
                  },
                }))
              }
            />
          </Field>
        </div>
      </section>

      <BrandReferenceAssets
        title={t("brandSetup.sections.logos")}
        description={t("brandSetup.references.logoDescription")}
        uploadLabel={t("brandSetup.references.uploadLogo")}
        emptyTitle={t("brandSetup.references.emptyLogoTitle")}
        emptyDescription={t("brandSetup.references.emptyLogoDescription")}
        defaultType="logo"
        allowedTypes={LOGO_REFERENCE_TYPES}
        references={brief.references.filter((reference) => reference.type === "logo")}
        onChange={onChange}
      />

      <BrandReferenceAssets
        title={t("brandSetup.sections.references")}
        description={t("brandSetup.references.referenceDescription")}
        uploadLabel={t("brandSetup.references.uploadReference")}
        emptyTitle={t("brandSetup.references.emptyReferenceTitle")}
        emptyDescription={t("brandSetup.references.emptyReferenceDescription")}
        defaultType="mood"
        allowedTypes={VISUAL_REFERENCE_TYPES}
        references={brief.references.filter((reference) => reference.type !== "logo")}
        onChange={onChange}
      />

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.constraints")}</h2>
        <div className="space-y-4">
          <Field label={t("brandSetup.fields.mustUse")}>
            <Textarea
              value={joinLines(brief.constraints.mustUse)}
              onChange={(event) =>
                onChange((current) => ({
                  ...current,
                  constraints: {
                    ...current.constraints,
                    mustUse: splitLines(event.target.value),
                  },
                }))
              }
            />
          </Field>
          <Field label={t("brandSetup.fields.avoid")}>
            <Textarea
              value={joinLines(brief.constraints.avoid)}
              onChange={(event) =>
                onChange((current) => ({
                  ...current,
                  constraints: { ...current.constraints, avoid: splitLines(event.target.value) },
                }))
              }
            />
          </Field>
        </div>
      </section>

      {showAgentSummary ? (
        <section className="rounded-lg border border-border bg-card p-4">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">{t("brandSetup.drawer.agentSection")}</h2>
            {onApplySuggestedSummary ? (
              <Button type="button" variant="secondary" size="sm" onClick={onApplySuggestedSummary}>
                {t("brandSetup.agent.applySummary")}
              </Button>
            ) : null}
          </div>
          <div className="space-y-4">
            <Field label={t("brandSetup.fields.promptPrefix")}>
              <Textarea
                value={brief.agentSummary.promptPrefix}
                onChange={(event) =>
                  onChange((current) => ({
                    ...current,
                    agentSummary: {
                      ...current.agentSummary,
                      promptPrefix: event.target.value,
                      updatedAt: new Date().toISOString(),
                    },
                  }))
                }
              />
            </Field>
            <Field label={t("brandSetup.fields.referenceStrategy")}>
              <Textarea
                value={brief.agentSummary.referenceStrategy}
                onChange={(event) =>
                  onChange((current) => ({
                    ...current,
                    agentSummary: {
                      ...current.agentSummary,
                      referenceStrategy: event.target.value,
                      updatedAt: new Date().toISOString(),
                    },
                  }))
                }
              />
            </Field>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function ColorField({
  label,
  value,
  placeholder,
  onValueChange,
}: {
  label: string;
  value: string;
  placeholder: string;
  onValueChange: (hex: string) => void;
}) {
  const pickerValue = isHexColor(value) ? value : placeholder;
  return (
    <Field label={label}>
      <div className="flex h-10 items-center gap-2 rounded-md border border-input bg-background px-2">
        <input
          type="color"
          value={pickerValue}
          className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
          onChange={(event) => onValueChange(event.target.value.toUpperCase())}
        />
        <Input
          value={value}
          placeholder={placeholder}
          className="h-8 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
          onChange={(event) => onValueChange(event.target.value)}
        />
      </div>
    </Field>
  );
}
