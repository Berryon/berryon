import { PlusIcon, TrashIcon } from "@phosphor-icons/react";
import type { BrandColor } from "@repo/shared";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export function splitLines(value: string) {
  // Both forms normalize on save. Preserve spaces and blank lines while editing.
  return value.split("\n");
}

export function joinLines(values: string[] | undefined) {
  return (values ?? []).join("\n");
}

function isHexColor(value: string | undefined) {
  return /^#[0-9A-Fa-f]{6}$/.test(value ?? "");
}

export function Field({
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

export function LineListField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string[] | undefined;
  onChange: (value: string[]) => void;
}) {
  return (
    <Field label={label}>
      <Textarea
        value={joinLines(value)}
        onChange={(event) => onChange(splitLines(event.target.value))}
      />
    </Field>
  );
}

export function ColorField({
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

export function ColorPaletteEditor({
  title,
  colors,
  addLabel,
  namePlaceholder,
  usagePlaceholder,
  deleteLabel,
  defaultHex,
  showUsage = true,
  onChange,
}: {
  title: string;
  colors: BrandColor[];
  addLabel: string;
  namePlaceholder: string;
  usagePlaceholder: string;
  deleteLabel: string;
  defaultHex: string;
  showUsage?: boolean;
  onChange: (colors: BrandColor[]) => void;
}) {
  const [rowKeys, setRowKeys] = useState(() => colors.map((_, id) => id));
  const keys = rowKeys.length === colors.length ? rowKeys : colors.map((_, id) => id);
  const addColor = () => {
    setRowKeys([...keys, Math.max(-1, ...keys) + 1]);
    onChange([...colors, { hex: defaultHex }]);
  };
  const removeColor = (index: number) => {
    setRowKeys(keys.filter((_, i) => i !== index));
    onChange(colors.filter((_, i) => i !== index));
  };
  const updateColor = (index: number, patch: Partial<BrandColor>) => {
    onChange(colors.map((color, i) => (i === index ? { ...color, ...patch } : color)));
  };

  return (
    <div className="space-y-2 rounded-lg border border-border bg-background/70 p-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={addColor}>
          <PlusIcon className="mr-1 h-3.5 w-3.5" />
          {addLabel}
        </Button>
      </div>
      <div className="space-y-2">
        {colors.map((color, index) => (
          <div
            key={keys[index]}
            className={cn(
              "grid gap-2",
              showUsage ? "grid-cols-[32px_1fr_1fr_32px]" : "grid-cols-[32px_1fr_32px]",
            )}
          >
            <input
              type="color"
              aria-label={`${title} ${index + 1}`}
              value={isHexColor(color.hex) ? color.hex : defaultHex}
              className="h-9 w-8 cursor-pointer rounded border border-input bg-background p-1"
              onChange={(event) => updateColor(index, { hex: event.target.value.toUpperCase() })}
            />
            <Input
              value={color.name ?? ""}
              placeholder={namePlaceholder}
              onChange={(event) => updateColor(index, { name: event.target.value })}
            />
            {showUsage ? (
              <Input
                value={color.usage ?? ""}
                placeholder={usagePlaceholder}
                onChange={(event) => updateColor(index, { usage: event.target.value })}
              />
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={deleteLabel}
              className="h-9 w-8"
              onClick={() => removeColor(index)}
            >
              <TrashIcon className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
