import { Button } from "@/components/ui/button";
import type { CutoutBackdrop } from "./image-comparison-slider";

export function CutoutBackdropToggle({
  checkerLabel,
  darkLabel,
  label,
  onChange,
  value,
}: {
  checkerLabel: string;
  darkLabel: string;
  label: string;
  onChange: (value: CutoutBackdrop) => void;
  value: CutoutBackdrop;
}) {
  const options = [
    { id: "checkerboard" as const, label: checkerLabel },
    { id: "dark" as const, label: darkLabel },
  ];

  return (
    <fieldset
      className="m-0 inline-flex min-w-0 rounded-full border border-border bg-card p-1"
      data-testid="cutout-backdrop-toggle"
    >
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <Button
          aria-pressed={value === option.id}
          className="h-8 rounded-full px-3"
          key={option.id}
          onClick={() => onChange(option.id)}
          size="sm"
          type="button"
          variant={value === option.id ? "default" : "ghost"}
        >
          {option.label}
        </Button>
      ))}
    </fieldset>
  );
}
