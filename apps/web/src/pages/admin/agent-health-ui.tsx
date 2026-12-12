import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { HEALTH_PAGE_SIZE, type HealthHit, healthStatusSchema } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { ApiError } from "@/lib/api";
import { formatAgentDuration } from "./agent-conversation-format";

export function useHealthLabels() {
  const { t, i18n } = useTranslation("admin");
  const locale = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const date = new Intl.DateTimeFormat(locale, {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const stamp = (iso: string | null) => (iso ? date.format(new Date(iso)) : "—");
  const states = Object.fromEntries(
    healthStatusSchema.options.map((key) => [key, t(`agentHealth.states.${key}`)]),
  );
  function evidence(hit: HealthHit) {
    return [
      hit.firstChunkMs !== null
        ? t("agentHealth.firstChunk", { duration: formatAgentDuration(hit.firstChunkMs) })
        : null,
      hit.code,
      hit.verdict === "confirmed"
        ? t("agentHealth.confirmed")
        : hit.verdict === "candidate"
          ? t("agentHealth.candidate")
          : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  return { t, stamp, states, evidence };
}

export function Picker({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: Record<string, string>;
  onChange: (next: string) => void;
  disabled?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        aria-label={label}
        className="w-auto gap-1 rounded-lg bg-card px-2 sm:min-w-30 sm:gap-3 sm:pl-3"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(options).map(([key, text]) => (
          <SelectItem key={key} value={key} disabled={disabled === key}>
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function HealthPager({
  page,
  matches,
  onChange,
}: {
  page: number;
  matches: number;
  onChange: (page: number) => void;
}) {
  const { t } = useTranslation("admin");
  const total = Math.max(1, Math.ceil(matches / HEALTH_PAGE_SIZE));
  if (total === 1 && page === 1) return null;
  return (
    <div className="mt-4 flex items-center justify-end gap-3 text-sm">
      <Button
        variant="outline"
        size="icon"
        aria-label={t("agentConversations.pagination.previous")}
        disabled={page <= 1}
        onClick={() => onChange(Math.min(total, page - 1))}
      >
        <CaretLeft />
      </Button>
      <span>{t("agentConversations.pagination.page", { page, total })}</span>
      <Button
        variant="outline"
        size="icon"
        aria-label={t("agentConversations.pagination.next")}
        disabled={page >= total}
        onClick={() => onChange(page + 1)}
      >
        <CaretRight />
      </Button>
    </div>
  );
}

export function HealthReadState({ retry }: { retry?: () => void }) {
  const { t } = useTranslation("admin");
  return (
    <div aria-live="polite" className="space-y-3 py-12 text-center text-sm text-muted-foreground">
      {retry ? (
        <>
          <p className="text-destructive">{t("agentHealth.fetchFailed")}</p>
          <Button variant="outline" size="sm" onClick={retry}>
            {t("agentConversations.retry")}
          </Button>
        </>
      ) : (
        t("agentHealth.loading")
      )}
    </div>
  );
}

export function HealthWriteError({ error, reload }: { error: Error | null; reload?: () => void }) {
  const { t } = useTranslation("admin");
  if (!error) return null;
  const code = error instanceof ApiError ? error.code : undefined;
  const message =
    code === "HEALTH_CONFLICT"
      ? t("agentHealth.conflict")
      : code === "HEALTH_NOT_FOUND"
        ? t("agentHealth.missing")
        : code === "HEALTH_INVALID_RELEASE"
          ? t("agentHealth.badRelease")
          : code === "HEALTH_INVALID_PASS"
            ? t("agentHealth.badPass")
            : code === "HEALTH_RECURRENCE"
              ? t("agentHealth.recurrence")
              : t("agentHealth.saveFailed");
  return (
    <div role="alert" className="text-sm text-destructive">
      {message}
      {reload && code === "HEALTH_CONFLICT" && (
        <Button className="ml-2" variant="outline" size="sm" onClick={reload}>
          {t("agentHealth.refresh")}
        </Button>
      )}
    </div>
  );
}
