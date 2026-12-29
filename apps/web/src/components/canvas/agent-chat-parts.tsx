import { ArrowDownIcon, ArrowUpRightIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { useBrokenMedia } from "@/hooks/use-broken-media";
import { cn } from "@/lib/utils";

export function AgentEmptyState({
  icon,
  title,
  description,
  children,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="relative flex flex-1 overflow-x-hidden overflow-y-auto px-3.5 py-5 text-muted-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 top-6 h-24 rounded-full bg-primary/8 blur-3xl"
      />

      <div className="relative m-auto w-full max-w-sm">
        <div className="flex items-center gap-3 px-0.5">
          <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border/80 bg-accent/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
            {icon ?? (
              <img
                src="/assets/logo.webp"
                alt=""
                aria-hidden="true"
                className="h-7 w-7 object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.4)]"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">{title}</p>
            {description ? (
              <p className="mt-0.5 text-[11.5px] leading-4 text-muted-foreground">{description}</p>
            ) : null}
          </div>
        </div>

        {children}
      </div>
    </div>
  );
}

export function AgentStarterCard({
  badge,
  title,
  hint,
  coverSrc,
  disabled,
  onClick,
  className,
}: {
  badge: string;
  title: string;
  hint: string;
  coverSrc?: string;
  disabled: boolean;
  onClick: () => void;
  className?: string;
}) {
  const cover = useBrokenMedia(coverSrc);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "group relative aspect-[4/4.35] w-full cursor-pointer overflow-hidden rounded-xl border border-border/75 bg-card text-left transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-primary/55 hover:shadow-[0_14px_30px_rgba(0,0,0,0.45)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 motion-reduce:transform-none motion-reduce:transition-none",
        className,
      )}
    >
      {cover.src ? (
        <CdnImage
          src={cover.src}
          onError={cover.onError}
          alt={title}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.07] motion-reduce:transform-none motion-reduce:transition-none"
        />
      ) : null}

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/35 to-background/10"
      />

      <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-1">
        <span className="inline-flex max-w-[78%] truncate rounded-full border border-foreground/15 bg-background/65 px-2 py-0.5 text-[10px] font-medium text-foreground backdrop-blur-md">
          {badge}
        </span>
        <span
          aria-hidden="true"
          className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground opacity-0 shadow-sm transition-[opacity,transform] duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 motion-reduce:transform-none motion-reduce:transition-none"
        >
          <ArrowUpRightIcon className="h-3 w-3" weight="bold" />
        </span>
      </div>

      <div className="absolute inset-x-2.5 bottom-2.5">
        <span className="block truncate text-xs font-semibold leading-tight text-foreground">
          {title}
        </span>
        <span className="mt-0.5 block truncate text-[10.5px] leading-tight text-foreground/75">
          {hint}
        </span>
      </div>
    </button>
  );
}

export function ScrollToBottomButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation("canvas");
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("chat.scrollToBottom")}
      title={t("chat.scrollToBottom")}
      className="absolute bottom-3 left-1/2 z-20 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full border border-border/80 bg-popover text-foreground shadow-[0_8px_24px_hsl(var(--background)/0.35)] transition-all hover:bg-accent active:scale-95 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowDownIcon className="h-4 w-4" />
    </button>
  );
}
