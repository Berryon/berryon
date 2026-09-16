import { CaretUpDownIcon, CheckIcon, GlobeHemisphereWestIcon } from "@phosphor-icons/react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { persistLocalePreference } from "../../../src/lib/locale-preference";
import type { MarketingLocale } from "../../lib/i18n";

type LanguageOption = {
  href: string;
  label: string;
  locale: MarketingLocale;
};

type Props = {
  label: string;
  locale: MarketingLocale;
  options: readonly LanguageOption[];
};

export function MarketingLanguageSelect({ label, locale, options }: Props) {
  const selected = options.find((option) => option.locale === locale) ?? options[0];

  const selectLocale = (nextPath: string) => {
    const nextLocale = options.find((option) => option.href === nextPath)?.locale;
    if (!nextLocale) return;

    persistLocalePreference(nextLocale);
    window.location.assign(nextPath);
  };

  return (
    <SelectPrimitive.Root value={selected.href} onValueChange={selectLocale}>
      <SelectPrimitive.Trigger
        aria-label={label}
        className="inline-flex h-9 items-center gap-2 rounded-full border border-black/8 bg-white/80 px-3 font-medium text-[#4d4d4d] text-[13px] shadow-xs outline-hidden transition hover:bg-white hover:text-foreground focus:ring-2 focus:ring-ring"
        data-testid="marketing-language-switch"
        data-value={selected.href}
      >
        <GlobeHemisphereWestIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
        <span className="max-[420px]:sr-only">
          <SelectPrimitive.Value />
        </span>
        <SelectPrimitive.Icon asChild>
          <CaretUpDownIcon
            aria-hidden="true"
            className="h-3.5 w-3.5 opacity-50 max-[420px]:hidden"
          />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          align="end"
          className="z-50 min-w-36 overflow-hidden rounded-xl border border-black/8 bg-white p-1 text-foreground shadow-[0_16px_40px_rgba(26,26,26,0.14)]"
          position="popper"
          sideOffset={8}
        >
          <SelectPrimitive.Viewport>
            {options.map((option) => (
              <SelectPrimitive.Item
                className="relative flex h-9 cursor-default select-none items-center rounded-lg pr-8 pl-3 text-[13px] outline-hidden data-highlighted:bg-black/5 focus-visible:outline-hidden"
                key={option.locale}
                value={option.href}
              >
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-2.5">
                  <CheckIcon aria-hidden="true" className="h-4 w-4" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
