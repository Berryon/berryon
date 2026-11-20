import type {
  ImageSize,
  KlingLongImageLength,
  KlingLongImageRole,
  KlingLongImageSkill,
} from "@repo/shared";
import { useTranslation } from "react-i18next";

function PillGroup<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  label: (value: T) => string;
}) {
  return (
    <div className="flex items-center rounded-[10px] bg-muted/55 p-0.5 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.75)]">
      {options.map((option) => (
        <button
          type="button"
          key={option}
          onClick={() => onChange(option)}
          className={`flex-1 rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
            value === option
              ? "bg-background/95 text-foreground"
              : "text-muted-foreground hover:bg-accent/85 hover:text-foreground"
          }`}
        >
          {label(option)}
        </button>
      ))}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground/80">
      {children}
    </p>
  );
}

export interface LongImageSettingsProps {
  skill: KlingLongImageSkill;
  setSkill: (skill: KlingLongImageSkill) => void;
  length: KlingLongImageLength;
  setLength: (length: KlingLongImageLength) => void;
  singleRole: KlingLongImageRole;
  setSingleRole: (role: KlingLongImageRole) => void;
  referenceCount: number;
  imageSize: ImageSize;
  setImageSize: (size: ImageSize) => void;
}

export function LongImageSettings({
  skill,
  setSkill,
  length,
  setLength,
  singleRole,
  setSingleRole,
  referenceCount,
  imageSize,
  setImageSize,
}: LongImageSettingsProps) {
  const { t } = useTranslation("canvas");
  const lengths = ["short", "medium", "long"] as const;

  return (
    <>
      <div className="px-3.5 py-3.5">
        <SectionLabel>{t("settings.longImage.mode")}</SectionLabel>
        <PillGroup
          options={["ecommerce", "webpage"] as const}
          value={skill}
          onChange={setSkill}
          label={(value) => t(`settings.longImage.${value}`)}
        />
        <p className="mt-2 text-[11px] text-muted-foreground">{t("settings.longImage.notVideo")}</p>
      </div>
      {skill === "ecommerce" ? (
        <div className="border-t border-border/80 px-3.5 py-3.5">
          <SectionLabel>{t("settings.longImage.length")}</SectionLabel>
          <PillGroup
            options={lengths}
            value={length}
            onChange={setLength}
            label={(value) => t(`settings.longImage.lengthOption.${value}`)}
          />
          <p className="mt-2 text-[11px] text-muted-foreground">
            {t(`settings.longImage.${length}Hint`)}
          </p>
        </div>
      ) : null}
      <div className="border-t border-border/80 px-3.5 py-3.5">
        <SectionLabel>{t("settings.resolution")}</SectionLabel>
        <PillGroup
          options={["1K", "2K"] as const}
          value={imageSize === "2K" ? "2K" : "1K"}
          onChange={setImageSize}
          label={(value) => value}
        />
      </div>
      <div className="border-t border-border/80 px-3.5 py-3">
        <p className="text-[11px] text-muted-foreground">
          {skill === "ecommerce"
            ? t("settings.longImage.ecommerceRefs")
            : t("settings.longImage.webpageRefs")}
        </p>
        {skill === "webpage" && referenceCount === 1 ? (
          <div className="mt-2.5">
            <SectionLabel>{t("settings.longImage.singleRole")}</SectionLabel>
            <PillGroup
              options={["style", "subject"] as const}
              value={singleRole}
              onChange={setSingleRole}
              label={(value) => t(`settings.longImage.${value}`)}
            />
          </div>
        ) : null}
        <p className="mt-2 text-[11px] text-muted-foreground">{t("settings.longImage.wait")}</p>
      </div>
    </>
  );
}
