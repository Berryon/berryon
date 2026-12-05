import type { AppLanguage } from "./config";

export function formatCurrency(cents: number, currency: string, language: AppLanguage): string {
  const locale = language === "zh-CN" ? "zh-CN" : "en-US";

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}

export function formatCount(value: number, language: AppLanguage): string {
  const locale = language === "zh-CN" ? "zh-CN" : "en-US";
  return new Intl.NumberFormat(locale).format(value);
}

export function formatDate(value: Date | string, language: AppLanguage): string {
  const locale = language === "zh-CN" ? "zh-CN" : "en-US";
  return new Intl.DateTimeFormat(locale).format(new Date(value));
}

export function formatDateOnly(value: string, language: AppLanguage): string {
  const locale = language === "zh-CN" ? "zh-CN" : "en-US";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return formatDate(value, language);

  const [, year, month, day] = match;
  return new Intl.DateTimeFormat(locale).format(
    new Date(Number(year), Number(month) - 1, Number(day)),
  );
}

export function formatDateTime(value: Date | string, language: AppLanguage): string {
  const locale = language === "zh-CN" ? "zh-CN" : "en-US";

  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
