import { Fragment, type HTMLAttributes, useId, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { common } from "@/locales/en/common";
import { attachScreen } from "./loader-timing";

const tracks = [
  "M10 24.5C21 26.8 43 22.2 54 24.5",
  "M8 33.5C20 35.8 44 31.2 56 33.5",
  "M10 42.5C21 44.8 43 40.2 54 42.5",
];

function Strata() {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 54" width="84" height="71" fill="none">
      <circle
        className="strata-berry"
        cx="32"
        cy="11"
        r="6.2"
        stroke="var(--loader-blue)"
        strokeOpacity=".3"
      />
      <circle className="strata-berry" cx="32" cy="11" r="3.1" fill="var(--loader-blue)" />
      {tracks.map((d, index) => (
        <Fragment key={d}>
          <path
            d={d}
            stroke="currentColor"
            strokeOpacity=".13"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
          <path
            className={`strata-flow strata-flow-${index + 1}`}
            d={d}
            pathLength="100"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </Fragment>
      ))}
    </svg>
  );
}

export function BerryOrbit({
  region = false,
  className,
}: {
  region?: boolean;
  className?: string;
}) {
  const id = useId();
  const width = region ? 28 : 16;
  const center = width / 2;
  const radius = region ? 11.5 : 6.4;
  return (
    <svg
      aria-hidden="true"
      width={width}
      height={width}
      viewBox={`0 0 ${width} ${width}`}
      fill="none"
      className={cn("shrink-0", className)}
    >
      {region && (
        <defs>
          <linearGradient id={id} x2="100%" y2="100%">
            <stop stopColor="var(--loader-blue)" />
            <stop offset=".55" stopColor="var(--loader-amber)" />
            <stop offset="1" stopColor="var(--loader-yellow)" />
          </linearGradient>
        </defs>
      )}
      <circle
        cx={center}
        cy={center}
        r={radius}
        stroke="currentColor"
        strokeOpacity=".2"
        strokeWidth={region ? 1.2 : 1.3}
      />
      <circle
        className="berry-orbit-arc"
        cx={center}
        cy={center}
        r={radius}
        stroke={region ? `url(#${id})` : "currentColor"}
        strokeWidth="1.6"
        strokeLinecap="round"
        pathLength="100"
        strokeDasharray="30 70"
      />
      <circle
        cx={center}
        cy={center}
        r={region ? 2.4 : 1.4}
        fill={region ? "var(--loader-blue)" : "currentColor"}
      />
    </svg>
  );
}

export function BerryonLoader({
  size,
  label,
}: {
  size: "screen" | "region" | "inline";
  label?: string;
}) {
  const ref = useRef<HTMLOutputElement>(null);
  const { t, ready } = useTranslation("common", { i18n, useSuspense: false });
  const text = label ?? (ready ? t("status.loaderLabel") : common.status.loaderLabel);
  useLayoutEffect(() => {
    if (size === "screen" && ref.current) return attachScreen(ref.current);
  }, [size]);
  return (
    <output
      ref={ref}
      className={`berry-loader berry-loader-${size}`}
      data-berryon-screen={size === "screen" ? "" : undefined}
      aria-live="polite"
    >
      <span className="sr-only">{text}</span>
      {size === "screen" ? <Strata /> : <BerryOrbit region={size === "region"} />}
      {(size === "screen" || (size === "region" && label)) && (
        <span
          className="berry-loader-copy text-xs tracking-[.02em] text-muted-foreground"
          aria-hidden="true"
        >
          {text}
        </span>
      )}
    </output>
  );
}

export function Skeleton({
  as: Tag = "div",
  className,
  ...props
}: HTMLAttributes<HTMLElement> & { as?: "div" | "span" }) {
  return <Tag aria-hidden="true" {...props} className={cn("berryon-skeleton", className)} />;
}
