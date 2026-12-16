import type { BrandBrief, BrandFontId } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { BrandFontSelector } from "@/components/brand-kit/brand-font-selector";
import {
  ColorPaletteEditor,
  Field,
  LineListField,
} from "@/components/brand-kit/brand-form-controls";
import { BrandReferenceAssets } from "@/components/brand-kit/brand-reference-assets";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface BrandBriefFormProps {
  brief: BrandBrief;
  onChange: (updater: (current: BrandBrief) => BrandBrief) => void;
  className?: string;
  layout?: "grid" | "stack";
}

export function BrandBriefForm({
  brief,
  onChange,
  className,
  layout = "grid",
}: BrandBriefFormProps) {
  const { t } = useTranslation("canvas");
  const isGrid = layout === "grid";
  const updateBrief = (patch: Partial<BrandBrief>) =>
    onChange((current) => ({ ...current, ...patch }));
  const updateTypography = (primaryFontId?: BrandFontId) =>
    updateBrief({
      visualDirection: {
        ...brief.visualDirection,
        typography: {
          ...brief.visualDirection.typography,
          primaryFontId,
        },
      },
    });

  return (
    <div className={cn(isGrid ? "grid gap-4 md:grid-cols-2" : "space-y-5", className)}>
      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.identity")}</h2>
        <Field label={t("brandSetup.fields.name")}>
          <Input
            required
            value={brief.identity.name}
            onChange={(event) =>
              updateBrief({ identity: { ...brief.identity, name: event.target.value } })
            }
          />
        </Field>
      </section>

      <BrandReferenceAssets
        title={t("brandSetup.sections.logos")}
        description={t("brandSetup.references.logoDescription")}
        uploadLabel={t("brandSetup.references.uploadLogo")}
        emptyTitle={t("brandSetup.references.emptyLogoTitle")}
        emptyDescription={t("brandSetup.references.emptyLogoDescription")}
        defaultType="logo"
        references={brief.references.filter((reference) => reference.type === "logo")}
        onChange={onChange}
      />

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.colors")}</h2>
        <div className="space-y-4">
          <ColorPaletteEditor
            title={t("brandSetup.fields.primaryPalette")}
            colors={brief.visualDirection.primaryColors}
            defaultHex="#F8F5EF"
            addLabel={t("brandSetup.palette.addColor")}
            namePlaceholder={t("brandSetup.palette.namePlaceholder")}
            usagePlaceholder={t("brandSetup.palette.usagePlaceholder")}
            deleteLabel={t("brandSetup.palette.removeColor")}
            showUsage={false}
            onChange={(primaryColors) =>
              updateBrief({ visualDirection: { ...brief.visualDirection, primaryColors } })
            }
          />
          <ColorPaletteEditor
            title={t("brandSetup.fields.secondaryPalette")}
            colors={brief.visualDirection.secondaryColors}
            defaultHex="#9EB7AA"
            addLabel={t("brandSetup.palette.addColor")}
            namePlaceholder={t("brandSetup.palette.namePlaceholder")}
            usagePlaceholder={t("brandSetup.palette.usagePlaceholder")}
            deleteLabel={t("brandSetup.palette.removeColor")}
            showUsage={false}
            onChange={(secondaryColors) =>
              updateBrief({ visualDirection: { ...brief.visualDirection, secondaryColors } })
            }
          />
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.font")}</h2>
        <BrandFontSelector
          value={brief.visualDirection.typography.primaryFontId}
          onValueChange={updateTypography}
        />
      </section>

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.visualGuide")}</h2>
        <Field label={t("brandSetup.fields.styleSummary")}>
          <Textarea
            value={brief.visualDirection.styleSummary}
            onChange={(event) =>
              updateBrief({
                visualDirection: {
                  ...brief.visualDirection,
                  styleSummary: event.target.value,
                },
              })
            }
          />
        </Field>
      </section>

      <BrandReferenceAssets
        title={t("brandSetup.sections.references")}
        description={t("brandSetup.references.referenceDescription")}
        uploadLabel={t("brandSetup.references.uploadReference")}
        emptyTitle={t("brandSetup.references.emptyReferenceTitle")}
        emptyDescription={t("brandSetup.references.emptyReferenceDescription")}
        defaultType="mood"
        references={brief.references.filter((reference) => reference.type !== "logo")}
        onChange={onChange}
      />

      <Accordion
        type="single"
        collapsible
        className={cn("rounded-lg border border-border bg-card px-4", isGrid && "md:col-span-2")}
      >
        <AccordionItem value="advanced" className="border-b-0">
          <AccordionTrigger className="text-sm hover:no-underline">
            {t("brandSetup.sections.advanced")}
          </AccordionTrigger>
          <AccordionContent className="space-y-4">
            <Field label={t("brandSetup.fields.positioning")}>
              <Textarea
                value={brief.identity.positioning}
                onChange={(event) =>
                  updateBrief({
                    identity: { ...brief.identity, positioning: event.target.value },
                  })
                }
              />
            </Field>
            <Field label={t("brandSetup.fields.audience")}>
              <Input
                value={brief.identity.audience ?? ""}
                onChange={(event) =>
                  updateBrief({ identity: { ...brief.identity, audience: event.target.value } })
                }
              />
            </Field>
            <LineListField
              label={t("brandSetup.fields.tone")}
              value={brief.voice.tone}
              onChange={(tone) => updateBrief({ voice: { ...brief.voice, tone } })}
            />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
