import {
  ColorPaletteEditor,
  Field,
  LineListField,
  splitLines,
} from "@/components/brand-kit/brand-form-controls";
import { BrandReferenceAssets } from "@/components/brand-kit/brand-reference-assets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { BrandBrief } from "@repo/shared";
import { useTranslation } from "react-i18next";

const LOGO_REFERENCE_TYPES = ["logo"] as const;
const VISUAL_REFERENCE_TYPES = ["product", "mood", "layout", "other"] as const;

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
  const updateBrief = (patch: Partial<BrandBrief>) =>
    onChange((current) => ({ ...current, ...patch }));

  return (
    <div className={cn(isGrid ? "grid gap-4 md:grid-cols-2" : "space-y-5", className)}>
      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.identity")}</h2>
        <div className="space-y-4">
          <Field label={t("brandSetup.fields.name")}>
            <Input
              value={brief.identity.name}
              onChange={(event) =>
                updateBrief({ identity: { ...brief.identity, name: event.target.value } })
              }
            />
          </Field>
          <Field label={t("brandSetup.fields.positioning")}>
            <Textarea
              value={brief.identity.positioning}
              onChange={(event) =>
                updateBrief({ identity: { ...brief.identity, positioning: event.target.value } })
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
            label={t("brandSetup.fields.personality")}
            value={brief.identity.personality}
            onChange={(personality) =>
              updateBrief({ identity: { ...brief.identity, personality } })
            }
          />
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.visual")}</h2>
        <div className="space-y-4">
          <LineListField
            label={t("brandSetup.fields.keywords")}
            value={brief.visualDirection.keywords}
            onChange={(keywords) =>
              updateBrief({
                visualDirection: { ...brief.visualDirection, keywords },
              })
            }
          />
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

      <section className="rounded-lg border border-border bg-card p-4 md:row-span-2">
        <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.system")}</h2>
        <div className="space-y-4">
          <ColorPaletteEditor
            title={t("brandSetup.fields.primaryPalette")}
            colors={brief.visualDirection.primaryColors}
            defaultHex="#F8F5EF"
            addLabel={t("brandSetup.palette.addColor")}
            namePlaceholder={t("brandSetup.palette.namePlaceholder")}
            usagePlaceholder={t("brandSetup.palette.usagePlaceholder")}
            deleteLabel={t("brandSetup.references.delete")}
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
            deleteLabel={t("brandSetup.references.delete")}
            onChange={(secondaryColors) =>
              updateBrief({ visualDirection: { ...brief.visualDirection, secondaryColors } })
            }
          />
          <ColorPaletteEditor
            title={t("brandSetup.fields.neutralPalette")}
            colors={brief.visualDirection.neutralColors}
            defaultHex="#09090B"
            addLabel={t("brandSetup.palette.addColor")}
            namePlaceholder={t("brandSetup.palette.namePlaceholder")}
            usagePlaceholder={t("brandSetup.palette.usagePlaceholder")}
            deleteLabel={t("brandSetup.references.delete")}
            onChange={(neutralColors) =>
              updateBrief({ visualDirection: { ...brief.visualDirection, neutralColors } })
            }
          />
          <TypographyFields brief={brief} updateBrief={updateBrief} />
        </div>
      </section>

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

      <GraphicAndLayoutSection brief={brief} updateBrief={updateBrief} />
      <VoiceSection brief={brief} updateBrief={updateBrief} />
      <RulesSection brief={brief} updateBrief={updateBrief} />
      {showAgentSummary ? (
        <AgentSummarySection
          brief={brief}
          updateBrief={updateBrief}
          onApplySuggestedSummary={onApplySuggestedSummary}
        />
      ) : null}
    </div>
  );
}

function TypographyFields({
  brief,
  updateBrief,
}: {
  brief: BrandBrief;
  updateBrief: (patch: Partial<BrandBrief>) => void;
}) {
  const { t } = useTranslation("canvas");
  const typography = brief.visualDirection.typography;
  const updateTypography = (patch: Partial<typeof typography>) =>
    updateBrief({
      visualDirection: {
        ...brief.visualDirection,
        typography: { ...typography, ...patch },
      },
    });

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-3 gap-2">
        <Field label={t("brandSetup.fields.headlineFont")}>
          <Input
            value={typography.headlineFont ?? ""}
            onChange={(event) => updateTypography({ headlineFont: event.target.value })}
          />
        </Field>
        <Field label={t("brandSetup.fields.bodyFont")}>
          <Input
            value={typography.bodyFont ?? ""}
            onChange={(event) => updateTypography({ bodyFont: event.target.value })}
          />
        </Field>
        <Field label={t("brandSetup.fields.numericFont")}>
          <Input
            value={typography.numericFont ?? ""}
            onChange={(event) => updateTypography({ numericFont: event.target.value })}
          />
        </Field>
      </div>
      <Field label={t("brandSetup.fields.typography")}>
        <Textarea
          value={typography.personality}
          onChange={(event) => updateTypography({ personality: event.target.value })}
        />
      </Field>
      <Field label={t("brandSetup.fields.hierarchyNotes")}>
        <Textarea
          value={typography.hierarchyNotes ?? ""}
          onChange={(event) => updateTypography({ hierarchyNotes: event.target.value })}
        />
      </Field>
    </div>
  );
}

function GraphicAndLayoutSection({
  brief,
  updateBrief,
}: {
  brief: BrandBrief;
  updateBrief: (patch: Partial<BrandBrief>) => void;
}) {
  const { t } = useTranslation("canvas");
  const graphicLanguage = brief.visualDirection.graphicLanguage;
  const layoutSystem = brief.visualDirection.layoutSystem;

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.language")}</h2>
      <div className="space-y-4">
        <LineListField
          label={t("brandSetup.fields.shapes")}
          value={graphicLanguage.shapes}
          onChange={(shapes) =>
            updateBrief({
              visualDirection: {
                ...brief.visualDirection,
                graphicLanguage: { ...graphicLanguage, shapes },
              },
            })
          }
        />
        <Field label={t("brandSetup.fields.iconStyle")}>
          <Textarea
            value={graphicLanguage.iconStyle}
            onChange={(event) =>
              updateBrief({
                visualDirection: {
                  ...brief.visualDirection,
                  graphicLanguage: { ...graphicLanguage, iconStyle: event.target.value },
                },
              })
            }
          />
        </Field>
        <Field label={t("brandSetup.fields.preferredFormats")}>
          <Textarea
            value={layoutSystem.preferredFormats.join("\n")}
            onChange={(event) =>
              updateBrief({
                visualDirection: {
                  ...brief.visualDirection,
                  layoutSystem: {
                    ...layoutSystem,
                    preferredFormats: splitLines(event.target.value),
                  },
                },
              })
            }
          />
        </Field>
        <Field label={t("brandSetup.fields.composition")}>
          <Textarea
            value={layoutSystem.composition}
            onChange={(event) =>
              updateBrief({
                visualDirection: {
                  ...brief.visualDirection,
                  layoutSystem: { ...layoutSystem, composition: event.target.value },
                },
              })
            }
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("brandSetup.fields.density")}>
            <Input
              value={layoutSystem.density}
              onChange={(event) =>
                updateBrief({
                  visualDirection: {
                    ...brief.visualDirection,
                    layoutSystem: { ...layoutSystem, density: event.target.value },
                  },
                })
              }
            />
          </Field>
          <Field label={t("brandSetup.fields.logoPlacement")}>
            <Input
              value={layoutSystem.logoPlacement}
              onChange={(event) =>
                updateBrief({
                  visualDirection: {
                    ...brief.visualDirection,
                    layoutSystem: { ...layoutSystem, logoPlacement: event.target.value },
                  },
                })
              }
            />
          </Field>
        </div>
      </div>
    </section>
  );
}

function VoiceSection({
  brief,
  updateBrief,
}: {
  brief: BrandBrief;
  updateBrief: (patch: Partial<BrandBrief>) => void;
}) {
  const { t } = useTranslation("canvas");
  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.voice")}</h2>
      <div className="space-y-4">
        <LineListField
          label={t("brandSetup.fields.tone")}
          value={brief.voice.tone}
          onChange={(tone) => updateBrief({ voice: { ...brief.voice, tone } })}
        />
        <div className="grid grid-cols-2 gap-3">
          <LineListField
            label={t("brandSetup.fields.commonWords")}
            value={brief.voice.commonWords}
            onChange={(commonWords) => updateBrief({ voice: { ...brief.voice, commonWords } })}
          />
          <LineListField
            label={t("brandSetup.fields.forbiddenWords")}
            value={brief.voice.forbiddenWords}
            onChange={(forbiddenWords) =>
              updateBrief({ voice: { ...brief.voice, forbiddenWords } })
            }
          />
        </div>
        <Field label={t("brandSetup.fields.headlineStyle")}>
          <Textarea
            value={brief.voice.headlineStyle}
            onChange={(event) =>
              updateBrief({ voice: { ...brief.voice, headlineStyle: event.target.value } })
            }
          />
        </Field>
        <Field label={t("brandSetup.fields.ctaStyle")}>
          <Textarea
            value={brief.voice.ctaStyle}
            onChange={(event) =>
              updateBrief({ voice: { ...brief.voice, ctaStyle: event.target.value } })
            }
          />
        </Field>
      </div>
    </section>
  );
}

function RulesSection({
  brief,
  updateBrief,
}: {
  brief: BrandBrief;
  updateBrief: (patch: Partial<BrandBrief>) => void;
}) {
  const { t } = useTranslation("canvas");
  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <h2 className="mb-4 text-sm font-semibold">{t("brandSetup.sections.constraints")}</h2>
      <div className="space-y-4">
        <LineListField
          label={t("brandSetup.fields.mustUse")}
          value={brief.constraints.mustUse}
          onChange={(mustUse) => updateBrief({ constraints: { ...brief.constraints, mustUse } })}
        />
        <LineListField
          label={t("brandSetup.fields.avoid")}
          value={brief.constraints.avoid}
          onChange={(avoid) => updateBrief({ constraints: { ...brief.constraints, avoid } })}
        />
        <LineListField
          label={t("brandSetup.fields.priorityRules")}
          value={brief.constraints.priorityRules}
          onChange={(priorityRules) =>
            updateBrief({ constraints: { ...brief.constraints, priorityRules } })
          }
        />
      </div>
    </section>
  );
}

function AgentSummarySection({
  brief,
  updateBrief,
  onApplySuggestedSummary,
}: {
  brief: BrandBrief;
  updateBrief: (patch: Partial<BrandBrief>) => void;
  onApplySuggestedSummary?: () => void;
}) {
  const { t } = useTranslation("canvas");
  const updateAgentSummary = (patch: Partial<BrandBrief["agentSummary"]>) =>
    updateBrief({
      agentSummary: {
        ...brief.agentSummary,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    });

  return (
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
            onChange={(event) => updateAgentSummary({ promptPrefix: event.target.value })}
          />
        </Field>
        <Field label={t("brandSetup.fields.referenceStrategy")}>
          <Textarea
            value={brief.agentSummary.referenceStrategy}
            onChange={(event) => updateAgentSummary({ referenceStrategy: event.target.value })}
          />
        </Field>
        <Field label={t("brandSetup.fields.negativePrompt")}>
          <Textarea
            value={brief.agentSummary.negativePrompt}
            onChange={(event) => updateAgentSummary({ negativePrompt: event.target.value })}
          />
        </Field>
        <Field label={t("brandSetup.fields.missingInfoPolicy")}>
          <Textarea
            value={brief.agentSummary.missingInfoPolicy}
            onChange={(event) => updateAgentSummary({ missingInfoPolicy: event.target.value })}
          />
        </Field>
      </div>
    </section>
  );
}
