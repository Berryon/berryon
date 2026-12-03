import {
  isBackgroundDirection,
  MAX_BACKGROUND_DIRECTION_LENGTH,
  type UpscaleFactor,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { MarketingSelect } from "@/components/ui/marketing-select";

export function BackgroundDirection({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation("app", { keyPrefix: "homeTools" });
  const invalid = value.length > 0 && !isBackgroundDirection(value);
  return (
    <div className="grid gap-2">
      <label htmlFor="background-direction" className="text-sm font-medium">
        {t("direction")}
      </label>
      <Input
        id="background-direction"
        value={value}
        aria-invalid={invalid}
        aria-describedby="background-help"
        maxLength={MAX_BACKGROUND_DIRECTION_LENGTH}
        placeholder={t("example")}
        onChange={(event) => onChange(event.target.value)}
      />
      <p id="background-help" className="text-sm text-muted-foreground">
        {invalid ? t("invalid") : t("colorNote")}
      </p>
    </div>
  );
}
export function UpscaleSettings({
  value,
  onChange,
}: {
  value: UpscaleFactor;
  onChange: (value: UpscaleFactor) => void;
}) {
  const { t } = useTranslation("app", { keyPrefix: "homeTools" });
  return (
    <div className="grid gap-2">
      <label htmlFor="upscale-factor" className="text-sm font-medium">
        {t("factor")}
      </label>
      <MarketingSelect
        id="upscale-factor"
        value={value}
        onValueChange={(v) => onChange(v === "x4" ? "x4" : "x2")}
        options={[
          { value: "x2", label: "2×" },
          { value: "x4", label: "4×" },
        ]}
      />
    </div>
  );
}
